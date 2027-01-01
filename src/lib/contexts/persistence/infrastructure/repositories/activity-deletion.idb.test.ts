// SPDX-License-Identifier: Apache-2.0
import { deleteDB } from 'idb';
import { afterEach, expect, it } from 'vitest';
import { ok } from '$lib/shared-kernel/types';
import { jobId, type AnalysisJob } from '../../../analysis/domain/ports';
import { withTrainingDB } from '../db';
import { recordingRepository } from './training';

afterEach(async () => deleteDB('tmw'));

const storedJob = (id: string): AnalysisJob => {
	const separator = id.indexOf(':');
	return {
		id,
		kind: id.slice(0, separator) as AnalysisJob['kind'],
		targetId: id.slice(separator + 1),
		state: 'done',
		version: 1,
		attempts: 0,
		lastError: null,
		updatedAt: 0
	};
};

it('deletes owned activity data atomically and keeps a track shared by another activity', async () => {
	await withTrainingDB(async (db) => {
		const tx = db.transaction(
			[
				'analysis.recordings',
				'analysis.samples',
				'analysis.digests',
				'analysis.jobs',
				'analysis.climbs',
				'analysis.namedAttempts',
				'analysis.heatmapMaps',
				'riding.sessions',
				'outdoor.tracks'
			],
			'readwrite'
		);
		await Promise.all([
			...[
				{ id: 'delete', sport: 'ride', trackId: 'owned' },
				{ id: 'keep', sport: 'ride', trackId: 'shared' },
				{ id: 'other', sport: 'ride', trackId: 'shared' }
			].map((row) => tx.objectStore('analysis.recordings').put(row)),
			...['delete', 'keep', 'other'].map((id) =>
				tx.objectStore('analysis.samples').put({
					id,
					samples: [{ at: 0, power: 100, speedMps: null, grade: null, hr: null, cadence: null }]
				})
			),
			tx.objectStore('analysis.digests').put({ id: 'recordings:2026-12', shape: 1, rows: [] }),
			tx.objectStore('analysis.digests').put({ id: 'climbs', shape: 1, count: 2, rows: [] }),
			...[
				jobId('performance', 'delete'),
				jobId('terrain', 'owned'),
				jobId('named', 'owned'),
				jobId('performance', 'keep'),
				jobId('performance', 'other'),
				jobId('terrain', 'shared'),
				jobId('named', 'shared')
			].map((id) => tx.objectStore('analysis.jobs').put(storedJob(id))),
			tx.objectStore('analysis.climbs').put({ id: 'climb-owned', trackId: 'owned' } as never),
			tx.objectStore('analysis.climbs').put({ id: 'climb-shared', trackId: 'shared' } as never),
			tx.objectStore('analysis.namedAttempts').put({
				id: 'attempt-owned',
				trackId: 'owned'
			} as never),
			tx.objectStore('analysis.namedAttempts').put({
				id: 'attempt-shared',
				trackId: 'shared'
			} as never),
			tx.objectStore('analysis.heatmapMaps').put({ id: 'overview' } as never),
			tx.objectStore('riding.sessions').put({
				id: 'session-delete',
				recordingId: 'delete',
				mode: 'outdoor'
			} as never),
			tx.objectStore('riding.sessions').put({
				id: 'session-keep',
				recordingId: 'keep',
				mode: 'outdoor'
			} as never),
			tx.objectStore('outdoor.tracks').put({
				id: 'owned',
				sport: 'ride',
				startedAt: 0,
				status: 'saved',
				segments: []
			}),
			tx.objectStore('outdoor.tracks').put({
				id: 'shared',
				sport: 'ride',
				startedAt: 0,
				status: 'saved',
				segments: []
			}),
			tx.done
		]);
	});
	const recordings = recordingRepository();

	expect(await recordings.delete('delete')).toEqual(ok(true));
	await withTrainingDB(async (db) => {
		expect(await db.getAllKeys('analysis.recordings')).toEqual(['keep', 'other']);
		expect(await db.get('analysis.samples', 'delete')).toBeUndefined();
		expect(await db.getAllKeys('riding.sessions')).toEqual(['session-keep']);
		expect(await db.getAllKeys('outdoor.tracks')).toEqual(['shared']);
		expect((await db.getAllKeys('analysis.jobs')).sort()).toEqual(
			[
				jobId('performance', 'keep'),
				jobId('performance', 'other'),
				jobId('terrain', 'shared'),
				jobId('named', 'shared')
			].sort()
		);
		expect(await db.getAllKeys('analysis.climbs')).toEqual(['climb-shared']);
		expect(await db.getAllKeys('analysis.namedAttempts')).toEqual(['attempt-shared']);
		expect(await db.getAllKeys('analysis.digests')).toEqual([]);
		expect(await db.getAllKeys('analysis.heatmapMaps')).toEqual([]);
	});

	expect(await recordings.delete('keep')).toEqual(ok(true));
	await withTrainingDB(async (db) => {
		expect(await db.get('outdoor.tracks', 'shared')).toBeDefined();
		expect(await db.get('analysis.jobs', jobId('terrain', 'shared'))).toBeDefined();
		expect(await db.get('analysis.jobs', jobId('named', 'shared'))).toBeDefined();
		expect(await db.get('analysis.jobs', jobId('performance', 'keep'))).toBeUndefined();
		expect(await db.get('analysis.climbs', 'climb-shared')).toBeDefined();
	});

	expect(await recordings.delete('other')).toEqual(ok(true));
	await withTrainingDB(async (db) => {
		expect(await db.get('outdoor.tracks', 'shared')).toBeUndefined();
		expect(await db.get('analysis.jobs', jobId('terrain', 'shared'))).toBeUndefined();
		expect(await db.get('analysis.jobs', jobId('named', 'shared'))).toBeUndefined();
		expect(await db.get('analysis.climbs', 'climb-shared')).toBeUndefined();
		expect(await db.get('analysis.namedAttempts', 'attempt-shared')).toBeUndefined();
	});
	expect(await recordings.delete('missing')).toEqual(ok(false));
});

it('remembers what was deleted, but not a copy, a simulated ride or one without a start', async () => {
	const at = 1_700_000_000_500;
	const samples = [{ at, power: 1, speedMps: null, grade: null, hr: null, cadence: null }];
	await withTrainingDB(async (db) => {
		for (const row of [
			{ id: 'one', recordedAt: at },
			{ id: 'copy', recordedAt: at + 900 },
			{ id: 'simulated', recordedAt: at + 1e6, simulated: true },
			{ id: 'undated' },
			{ id: 'by-samples', sport: 'run' }
		])
			await db.put('analysis.recordings', { sport: 'ride', ...row });
		await db.put('analysis.samples', { id: 'by-samples', samples });
	});
	const deleted = () => withTrainingDB((db) => db.getAll('analysis.deleted'));
	const recordings = recordingRepository();
	for (const id of ['simulated', 'undated', 'copy']) await recordings.delete(id);
	expect(await deleted()).toEqual([]);
	for (const id of ['one', 'by-samples']) await recordings.delete(id);
	expect(await deleted()).toEqual([
		{ id: '1700000000:ride', startedAt: at, sport: 'ride' },
		{ id: '1700000000:run', startedAt: at, sport: 'run' }
	]);
});
