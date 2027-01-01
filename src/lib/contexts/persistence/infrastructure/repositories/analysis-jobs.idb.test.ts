// SPDX-License-Identifier: Apache-2.0
import { deleteDB } from 'idb';
import { afterEach, expect, it } from 'vitest';
import { ok } from '$lib/shared-kernel/types';
import { withTrainingDB } from '../db';
import {
	analysisJobRepository,
	recordingAnalysisWriter,
	recordingSamplesReader
} from './analysis-jobs.idb';

afterEach(async () => deleteDB('tmw'));

const job = {
	id: 'performance:ride',
	kind: 'performance' as const,
	targetId: 'ride',
	state: 'pending' as const,
	version: 0,
	attempts: 0,
	lastError: null,
	updatedAt: 1
};
const analysis = {
	tss: 42,
	loadMethod: 'powerTSS' as const,
	analysis: {
		version: 1,
		analyzedAt: 2,
		thresholdSource: 'history' as const,
		thresholdEntryIds: ['ride:2026-01-01']
	}
};

it('lists the keys of stored recordings and tracks and applies job changes together', async () => {
	await withTrainingDB(async (db) => {
		await db.put('analysis.recordings', { id: 'ride', sport: 'ride', samples: [] });
		await db.put('analysis.recordings', { id: 'typed', sport: 'swim', typed: true, tss: 20 });
		await db.put('outdoor.tracks', { id: 'track', points: [] });
	});
	const jobs = analysisJobRepository();
	expect(await jobs.sources()).toEqual(
		ok({ performance: ['ride'], terrain: ['track'], named: ['track'] })
	);
	const other = { ...job, id: 'terrain:track', kind: 'terrain' as const, targetId: 'track' };
	expect(await jobs.apply({ upsert: [job, other], remove: [] })).toEqual(ok(undefined));
	expect(await jobs.apply({ upsert: [], remove: [job.id] })).toEqual(ok(undefined));
	expect(await jobs.list()).toEqual(ok([other]));
});

it('lists tracks in start order from index keys, undated rows last', async () => {
	await withTrainingDB(async (db) => {
		await db.put('outdoor.tracks', {
			id: 'a-late',
			sport: 'ride',
			startedAt: 3,
			status: 'saved',
			segments: []
		});
		await db.put('outdoor.tracks', { id: 'b-undated', points: [] });
		await db.put('outdoor.tracks', {
			id: 'c-early',
			sport: 'ride',
			startedAt: 1,
			status: 'saved',
			segments: []
		});
		await db.put('outdoor.tracks', {
			id: 'd-mid',
			sport: 'run',
			startedAt: 2,
			status: 'saved',
			segments: []
		});
	});
	expect(await analysisJobRepository().sources()).toEqual(
		ok({
			performance: [],
			terrain: ['c-early', 'd-mid', 'a-late', 'b-undated'],
			named: ['c-early', 'd-mid', 'a-late', 'b-undated']
		})
	);
});

it('stores the analysis on the recording with its finished job, keeping other fields', async () => {
	await withTrainingDB((db) =>
		db.put('analysis.recordings', { id: 'ride', sport: 'ride', sessionRpe: 6, tss: null })
	);
	const done = { ...job, state: 'done' as const, version: 1 };
	expect(await recordingAnalysisWriter().save('ride', analysis, done)).toEqual(ok(true));
	expect(await withTrainingDB((db) => db.get('analysis.recordings', 'ride'))).toEqual({
		id: 'ride',
		sport: 'ride',
		sessionRpe: 6,
		...analysis
	});
	expect(await analysisJobRepository().list()).toEqual(ok([done]));
});

it('deletes the job of a recording that no longer exists', async () => {
	await analysisJobRepository().apply({ upsert: [job], remove: [] });
	expect(await recordingAnalysisWriter().save('ride', analysis, job)).toEqual(ok(false));
	expect(await analysisJobRepository().list()).toEqual(ok([]));
});

it('never lets background analysis overwrite a typed swim', async () => {
	const typed = { id: 'ride', sport: 'swim', typed: true as const, tss: 20, sessionRpe: 7 };
	await withTrainingDB((db) => db.put('analysis.recordings', typed));
	await analysisJobRepository().apply({ upsert: [job], remove: [] });
	expect(await recordingAnalysisWriter().save('ride', analysis, job)).toEqual(ok(false));
	expect(await withTrainingDB((db) => db.get('analysis.recordings', 'ride'))).toEqual(typed);
	expect(await analysisJobRepository().list()).toEqual(ok([]));
});

it('reads samples from their own store, falls back to a legacy inline row, and reports none', async () => {
	const samples = [{ at: 1, power: 200, speedMps: null, grade: null, hr: null, cadence: null }];
	await withTrainingDB(async (db) => {
		await db.put('analysis.samples', { id: 'split', samples });
		await db.put('analysis.recordings', { id: 'legacy', sport: 'ride', samples });
		await db.put('analysis.recordings', { id: 'summary', sport: 'ride' });
	});
	const reader = recordingSamplesReader();
	expect(await reader.get('split')).toEqual(ok(samples));
	expect(await reader.get('legacy')).toEqual(ok(samples));
	expect(await reader.get('summary')).toEqual(ok(null));
});
