// SPDX-License-Identifier: Apache-2.0
import { deleteDB } from 'idb';
import { afterEach, expect, it, vi } from 'vitest';
import { ok } from '$lib/shared-kernel/types';
import type { Track } from '../../../outdoor/domain/ports';
import { encodeTrack } from '../../../outdoor/infrastructure/acl/polyline';
import { withTrainingDB } from '../db';
import { importedActivityStore } from './imported-activity.idb';

afterEach(async () => deleteDB('tmw'));

const track = (id: string, startedAt: number): Track => ({
	id,
	sport: 'ride',
	startedAt,
	status: 'saved',
	segments: [
		{
			points: [
				{
					lat: 51,
					lng: 4,
					at: startedAt,
					elevation: 12,
					accuracy: null,
					speedMps: 8,
					paused: false,
					grade: null
				}
			]
		}
	]
});

it('collects duplicate identities from both recordings and tracks', async () => {
	const store = importedActivityStore(encodeTrack);
	await withTrainingDB(async (db) => {
		await db.add('analysis.recordings', {
			id: 'recording-1',
			sport: 'Ride',
			recordedAt: 1000
		});
		await db.add('analysis.recordings', {
			id: 'recording-2',
			sport: 'run',
			samples: [{ at: 2000, power: null, speedMps: null, grade: null, hr: null, cadence: null }]
		});
		await db.add('outdoor.tracks', encodeTrack(track('track-1', 3000)));
		// Legacy rows without a start carry no import identity.
		await db.add('outdoor.tracks', { id: 'track-legacy', points: [] });
	});
	// Track rows hold encoded points; the check reads the identity index keys only.
	const reads = [
		vi.spyOn(IDBObjectStore.prototype, 'getAll'),
		vi.spyOn(IDBObjectStore.prototype, 'get'),
		vi.spyOn(IDBObjectStore.prototype, 'openCursor'),
		vi.spyOn(IDBIndex.prototype, 'getAll'),
		vi.spyOn(IDBIndex.prototype, 'openCursor')
	];
	const identities = await store.identities();
	for (const read of reads) {
		const stores = read.mock.contexts.map((source) =>
			source instanceof IDBIndex ? source.objectStore.name : (source as IDBObjectStore).name
		);
		expect(stores).not.toContain('outdoor.tracks');
		read.mockRestore();
	}
	expect(identities.ok).toBe(true);
	if (!identities.ok) throw new Error(identities.error);
	expect(identities.value).toEqual([
		{ startedAt: 1000, sport: 'ride' },
		{ startedAt: 2000, sport: 'run' },
		{ startedAt: 3000, sport: 'ride' }
	]);
});

it('commits a recording and its track in one transaction or neither', async () => {
	const store = importedActivityStore(encodeTrack);
	const recording = {
		id: 'recording-1',
		sport: 'ride',
		recordedAt: 1000,
		trackId: 'track-1',
		durationMinutes: 10,
		samples: [{ at: 1000, power: 200, speedMps: null, grade: null, hr: null, cadence: null }]
	};
	expect(await store.saveAll([{ recording, track: track('track-1', 1000) }])).toEqual(ok([]));
	await withTrainingDB(async (db) => {
		// The summary and the samples commit together, in separate stores.
		const { samples, ...summary } = recording;
		expect(await db.get('analysis.recordings', 'recording-1')).toEqual(summary);
		expect(await db.get('analysis.samples', 'recording-1')).toEqual({ id: 'recording-1', samples });
		expect(await db.get('outdoor.tracks', 'track-1')).toEqual(encodeTrack(track('track-1', 1000)));
	});
	// Insert, not upsert: an occupied recording ID aborts the whole bundle.
	const conflict = await store.saveAll([
		{ recording: { ...recording, trackId: 'track-2' }, track: track('track-2', 2000) }
	]);
	expect(conflict.ok).toBe(false);
	await withTrainingDB(async (db) => {
		expect(await db.get('outdoor.tracks', 'track-2')).toBeUndefined();
	});
});

it('stores a recording without a track when the file had no GPS', async () => {
	const store = importedActivityStore(encodeTrack);
	expect(
		await store.saveAll([
			{ recording: { id: 'recording-2', sport: 'run', recordedAt: 5000, samples: [] } }
		])
	).toEqual(ok([]));
	const identities = await store.identities();
	expect(identities).toEqual(ok([{ startedAt: 5000, sport: 'run' }]));
});

it('commits a batch of activities in one transaction, or none when one conflicts', async () => {
	const store = importedActivityStore(encodeTrack);
	const recording = (id: string, recordedAt: number, trackId?: string) => ({
		id,
		sport: 'ride',
		recordedAt,
		...(trackId && { trackId }),
		samples: [{ at: recordedAt, power: 150, speedMps: null, grade: null, hr: null, cadence: null }]
	});
	expect(await store.saveAll([])).toEqual(ok([]));
	expect(
		await store.saveAll([
			{ recording: recording('r-1', 1000, 't-1'), track: track('t-1', 1000) },
			{ recording: recording('r-2', 2000) }
		])
	).toEqual(ok([]));
	expect(await store.identities()).toEqual(
		ok([
			{ startedAt: 1000, sport: 'ride' },
			{ startedAt: 2000, sport: 'ride' }
		])
	);
	// The second bundle reuses a stored ID: the first, valid one is rolled back with it.
	const conflict = await store.saveAll([
		{ recording: recording('r-3', 3000, 't-3'), track: track('t-3', 3000) },
		{ recording: recording('r-1', 4000) }
	]);
	expect(conflict).toEqual({ ok: false, error: expect.stringContaining('Importing activities') });
	await withTrainingDB(async (db) => {
		expect(await db.get('analysis.recordings', 'r-3')).toBeUndefined();
		expect(await db.get('analysis.samples', 'r-3')).toBeUndefined();
		expect(await db.get('outdoor.tracks', 't-3')).toBeUndefined();
		expect(await db.count('analysis.recordings')).toBe(2);
	});
});

it('titles only untitled recordings whose start and sport match', async () => {
	const store = importedActivityStore(encodeTrack);
	await withTrainingDB(async (db) => {
		await db.add('analysis.recordings', { id: 'untitled', sport: 'Ride', recordedAt: 1000 });
		await db.add('analysis.recordings', {
			id: 'titled',
			name: 'Kept',
			sport: 'ride',
			recordedAt: 2000
		});
		await db.add('analysis.recordings', { id: 'other-sport', sport: 'run', recordedAt: 1000 });
		await db.add('analysis.recordings', { id: 'undated', sport: 'ride' });
	});
	const result = await store.completeEarlier([
		{ startedAt: 1000, sport: 'ride', name: 'Zone 2' },
		{ startedAt: 2000, sport: 'ride', name: 'Replaced?' }
	]);
	expect(result).toEqual({ ok: true, value: 1 });
	const rows = await withTrainingDB((db) => db.getAll('analysis.recordings'));
	expect(Object.fromEntries(rows.map((row) => [row.id, row.name ?? null]))).toEqual({
		untitled: 'Zone 2',
		titled: 'Kept',
		'other-sport': null,
		undated: null
	});
	expect(await store.completeEarlier([])).toEqual({ ok: true, value: 0 });
});

it('adds a missing kind without replacing a kind already stored', async () => {
	const store = importedActivityStore(encodeTrack);
	await withTrainingDB(async (db) => {
		await db.add('analysis.recordings', { id: 'plain', sport: 'ride', recordedAt: 1000 });
		await db.add('analysis.recordings', {
			id: 'kinded',
			sport: 'ride',
			kind: 'mtb',
			recordedAt: 2000
		});
	});
	const result = await store.completeEarlier([
		{ startedAt: 1000, sport: 'ride', kind: 'gravel' },
		{ startedAt: 2000, sport: 'ride', kind: 'road' }
	]);
	expect(result).toEqual({ ok: true, value: 1 });
	const rows = await withTrainingDB((db) => db.getAll('analysis.recordings'));
	expect(Object.fromEntries(rows.map((row) => [row.id, row.kind]))).toEqual({
		plain: 'gravel',
		kinded: 'mtb'
	});
});

it('looks again when an activity came in since the run began, and stores only the others', async () => {
	const store = importedActivityStore(encodeTrack);
	expect(await store.identities()).toEqual(ok([]));
	// Another tab stores the same ride, a second off and of another name.
	await withTrainingDB((db) =>
		db.add('analysis.recordings', { id: 'other-tab', sport: 'ride', recordedAt: 61_000 })
	);
	const ride = (id: string, recordedAt: number) => ({
		recording: { id, sport: 'ride', recordedAt }
	});
	expect(await store.saveAll([ride('mine', 60_500), ride('next', 90_000)])).toEqual(ok(['mine']));
	await withTrainingDB(async (db) => {
		expect(await db.getAllKeys('analysis.recordings')).toEqual(['next', 'other-tab']);
	});
	// Nothing new since: no second look at the whole history.
	const reads = vi.spyOn(IDBObjectStore.prototype, 'getAll');
	expect(await store.saveAll([ride('last', 120_000)])).toEqual(ok([]));
	expect(reads.mock.contexts.map((one) => (one as IDBObjectStore).name)).not.toContain(
		'analysis.recordings'
	);
	reads.mockRestore();
});

it('forgets that an activity was deleted once it is stored again', async () => {
	const store = importedActivityStore(encodeTrack);
	const row = { id: '60:ride', startedAt: 60_500, sport: 'ride' };
	await withTrainingDB((db) => db.add('analysis.deleted', row));
	expect(await store.deleted()).toEqual(ok([row]));
	await store.saveAll([{ recording: { id: 'again', sport: 'ride', recordedAt: 61_000 } }]);
	expect(await store.deleted()).toEqual(ok([]));
});

/** A typed swim as the app stores it. */
const typedSwim = (id: string, recordedAt: number, distanceM = 2000) => ({
	id: `typed-swim-${id}`,
	typed: true as const,
	sport: 'swim',
	recordedAt,
	sessionRpe: 6,
	swim: { poolLength: null, lengths: [], distanceM, durationSeconds: 1200 }
});
/** A swim from a watch. */
const watchSwim = (id: string, recordedAt: number, distanceM = 2100) => ({
	id,
	sport: 'swim',
	recordedAt,
	swim: { poolLength: 25, lengths: [], distanceM, durationSeconds: 1100 },
	samples: []
});

it('replaces only the matching typed swim and keeps its plan link and RPE', async () => {
	const store = importedActivityStore(encodeTrack);
	const start = new Date(2027, 0, 1, 8).getTime();
	const planned = { planId: 'plan-1', plannedSessionId: 'session-1' };
	await withTrainingDB(async (db) => {
		await db.add('analysis.recordings', { ...typedSwim('a', start), ...planned });
		await db.add('analysis.recordings', typedSwim('other-day', start + 86_400_000));
		await db.add('analysis.jobs', {
			id: 'performance:typed-swim-a',
			kind: 'performance',
			targetId: 'typed-swim-a',
			state: 'pending',
			version: 0,
			attempts: 0,
			lastError: null,
			updatedAt: 1
		});
	});
	expect(await store.identities()).toEqual(ok([]));
	expect(await store.saveAll([{ recording: watchSwim('watch', start + 3_600_000) }])).toEqual(
		ok([])
	);
	await withTrainingDB(async (db) => {
		expect(await db.getAllKeys('analysis.recordings')).toEqual(['typed-swim-other-day', 'watch']);
		expect(await db.get('analysis.recordings', 'watch')).toMatchObject({
			...planned,
			sessionRpe: 6
		});
		expect(await db.get('analysis.jobs', 'performance:typed-swim-a')).toBeUndefined();
	});
});

it('lets one watch swim replace one typed swim, so the second swim of a day stays', async () => {
	const store = importedActivityStore(encodeTrack);
	const start = new Date(2027, 0, 1, 8).getTime();
	await withTrainingDB(async (db) => {
		await db.add('analysis.recordings', typedSwim('morning', start, 2000));
		await db.add('analysis.recordings', typedSwim('evening', start + 36_000_000, 2300));
	});
	await store.saveAll([
		{ recording: watchSwim('one', start, 2050) },
		{ recording: watchSwim('two', start + 60_000, 1990) }
	]);
	await withTrainingDB(async (db) =>
		expect((await db.getAllKeys('analysis.recordings')).sort()).toEqual(['one', 'two'])
	);
	await withTrainingDB((db) => db.add('analysis.recordings', typedSwim('late', start, 2000)));
	await withTrainingDB((db) => db.add('analysis.recordings', typedSwim('later', start, 2100)));
	await store.saveAll([{ recording: watchSwim('three', start + 120_000, 2000) }]);
	await withTrainingDB(async (db) =>
		expect(await db.getAllKeys('analysis.recordings')).toEqual([
			'one',
			'three',
			'two',
			'typed-swim-later'
		])
	);
});
