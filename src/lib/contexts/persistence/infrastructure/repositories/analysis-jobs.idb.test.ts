// SPDX-License-Identifier: Apache-2.0
import { deleteDB } from 'idb';
import { afterEach, expect, it } from 'vitest';
import { ok } from '$lib/shared-kernel/types';
import { withTrainingDB } from '../db';
import { analysisJobRepository, recordingAnalysisWriter } from './analysis-jobs.idb';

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
		await db.put('outdoor.tracks', { id: 'track', points: [] });
	});
	const jobs = analysisJobRepository();
	expect(await jobs.sources()).toEqual(ok({ performance: ['ride'], terrain: ['track'] }));
	const other = { ...job, id: 'terrain:track', kind: 'terrain' as const, targetId: 'track' };
	expect(await jobs.apply({ upsert: [job, other], remove: [] })).toEqual(ok(undefined));
	expect(await jobs.apply({ upsert: [], remove: [job.id] })).toEqual(ok(undefined));
	expect(await jobs.list()).toEqual(ok([other]));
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
