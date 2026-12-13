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
	expect(await store.save(recording, track('track-1', 1000))).toEqual(ok(undefined));
	await withTrainingDB(async (db) => {
		// The summary and the samples commit together, in separate stores.
		const { samples, ...summary } = recording;
		expect(await db.get('analysis.recordings', 'recording-1')).toEqual(summary);
		expect(await db.get('analysis.samples', 'recording-1')).toEqual({ id: 'recording-1', samples });
		expect(await db.get('outdoor.tracks', 'track-1')).toEqual(encodeTrack(track('track-1', 1000)));
	});
	// Insert, not upsert: an occupied recording ID aborts the whole bundle.
	const conflict = await store.save({ ...recording, trackId: 'track-2' }, track('track-2', 2000));
	expect(conflict.ok).toBe(false);
	await withTrainingDB(async (db) => {
		expect(await db.get('outdoor.tracks', 'track-2')).toBeUndefined();
	});
});

it('stores a recording without a track when the file had no GPS', async () => {
	const store = importedActivityStore(encodeTrack);
	expect(
		await store.save({ id: 'recording-2', sport: 'run', recordedAt: 5000, samples: [] })
	).toEqual(ok(undefined));
	const identities = await store.identities();
	expect(identities).toEqual(ok([{ startedAt: 5000, sport: 'run' }]));
});
