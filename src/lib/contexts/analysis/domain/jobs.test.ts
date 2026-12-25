// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import {
	ANALYSIS_VERSION,
	PERFORMANCE_VERSION,
	MAX_ATTEMPTS,
	NAMED_CLIMB_CATALOG_VERSION,
	failedAttempt,
	pendingJob,
	reconcileJobs,
	requeueForThresholds,
	requeueRecordings,
	runOrder,
	summarizeJobs,
	type AnalysisJob
} from './jobs';

const now = 1_000;
const done = (targetId: string, extra: Partial<AnalysisJob> = {}): AnalysisJob => ({
	...pendingJob('performance', targetId, 0),
	state: 'done',
	version: PERFORMANCE_VERSION,
	sport: 'ride',
	recordedAt: Date.parse('2026-05-01T08:00:00Z'),
	thresholdSource: 'history',
	...extra
});

describe('reconcileJobs', () => {
	it('adds a pending job for every stored recording and track without one', () => {
		expect(reconcileJobs({ performance: ['r1'], terrain: ['t1'] }, [], now)).toEqual({
			upsert: [pendingJob('performance', 'r1', now), pendingJob('terrain', 't1', now)],
			remove: []
		});
	});

	it('leaves current, pending and failed jobs alone and reruns jobs from an older version', () => {
		const jobs = [
			done('current'),
			done('stale', { version: PERFORMANCE_VERSION - 1 }),
			pendingJob('performance', 'waiting', 0),
			{ ...pendingJob('performance', 'broken', 0), state: 'failed' as const, attempts: 3 }
		];
		const { upsert, remove } = reconcileJobs(
			{ performance: ['current', 'stale', 'waiting', 'broken'], terrain: [] },
			jobs,
			now
		);
		expect(upsert).toEqual([{ ...jobs[1], state: 'pending', updatedAt: now }]);
		expect(remove).toEqual([]);
	});

	it('reruns performance from before the stored summary but leaves current terrain alone', () => {
		const jobs: AnalysisJob[] = [
			done('ride', { version: ANALYSIS_VERSION }),
			{ ...pendingJob('terrain', 'track', 0), state: 'done', version: ANALYSIS_VERSION }
		];
		const { upsert } = reconcileJobs({ performance: ['ride'], terrain: ['track'] }, jobs, now);
		expect(PERFORMANCE_VERSION).toBeGreaterThan(ANALYSIS_VERSION);
		expect(upsert.map((job) => job.id)).toEqual(['performance:ride']);
	});

	it('drops jobs whose recording or track no longer exists', () => {
		const orphan = pendingJob('terrain', 'gone', 0);
		expect(reconcileJobs({ performance: [], terrain: [] }, [orphan], now)).toEqual({
			upsert: [],
			remove: [orphan.id]
		});
	});

	it.each(['1', '2', '3', '4', '5'])(
		'reruns named release %s without rerunning other analysis',
		(catalogVersion) => {
			const sources = { performance: ['ride'], terrain: ['track'], named: ['track', 'current'] };
			const jobs: AnalysisJob[] = [
				done('ride'),
				{ ...pendingJob('terrain', 'track', 0), state: 'done', version: ANALYSIS_VERSION },
				{
					...pendingJob('named', 'track', 0),
					state: 'done',
					version: ANALYSIS_VERSION,
					catalogVersion
				},
				{
					...pendingJob('named', 'current', 0),
					state: 'done',
					version: ANALYSIS_VERSION,
					catalogVersion: NAMED_CLIMB_CATALOG_VERSION
				}
			];
			expect(reconcileJobs(sources, jobs, now)).toEqual({
				upsert: [{ ...jobs[2], state: 'pending', updatedAt: now }],
				remove: []
			});
		}
	);
});

describe('requeueForThresholds', () => {
	const from = Date.parse('2026-04-01T00:00:00Z');

	it('reruns finished or failed recordings of that sport from the changed date on', () => {
		const jobs = [
			done('after'),
			done('failed', { state: 'failed', attempts: MAX_ATTEMPTS, lastError: 'x' }),
			done('before', { recordedAt: from - 1 }),
			done('session', { thresholdSource: 'session' }),
			done('run', { sport: 'run' }),
			done('undated', { recordedAt: null }),
			pendingJob('performance', 'waiting', 0),
			{ ...pendingJob('terrain', 'track', 0), state: 'done' as const }
		];
		const { upsert } = requeueForThresholds(jobs, 'Ride', from, now);
		expect(upsert.map((job) => job.targetId)).toEqual(['after', 'failed']);
		expect(upsert[1]).toMatchObject({ state: 'pending', attempts: 0, lastError: null });
	});
});

describe('requeueRecordings', () => {
	it('reruns finished recordings and leaves failed ones, so repeated passes end', () => {
		const jobs = [
			done('a'),
			done('b'),
			done('failed', { state: 'failed', attempts: MAX_ATTEMPTS, lastError: 'x' })
		];
		const { upsert } = requeueRecordings(jobs, ['a', 'failed', 'gone'], now);
		expect(upsert.map((job) => job.targetId)).toEqual(['a']);
	});
});

describe('failedAttempt', () => {
	it('retries until the last allowed attempt, keeping the reason', () => {
		let job = pendingJob('terrain', 't', 0);
		for (let attempt = 1; attempt < MAX_ATTEMPTS; attempt++) {
			job = failedAttempt(job, 'Worker crashed.', now);
			expect(job).toMatchObject({ state: 'pending', attempts: attempt });
		}
		expect(failedAttempt(job, 'Worker crashed.', now)).toMatchObject({
			state: 'failed',
			attempts: MAX_ATTEMPTS,
			lastError: 'Worker crashed.'
		});
	});
});

it('summarizes pending work and failures with their reasons', () => {
	const failed = { ...pendingJob('terrain', 't', 0), state: 'failed' as const, lastError: 'x' };
	expect(summarizeJobs([pendingJob('performance', 'r', 0), done('d'), failed])).toEqual({
		pending: 1,
		failed: [{ kind: 'terrain', targetId: 't', lastError: 'x' }]
	});
});

describe('runOrder', () => {
	it('runs performance first, then terrain in the sources track start order', () => {
		const pending = [
			pendingJob('terrain', 'late', now),
			pendingJob('performance', 'r1', now),
			pendingJob('terrain', 'unlisted', now),
			pendingJob('terrain', 'early', now),
			pendingJob('performance', 'r2', now)
		];
		const sources = { performance: ['r2', 'r1'], terrain: ['early', 'late'] };
		expect(runOrder(pending, sources).map((job) => job.id)).toEqual([
			'performance:r1',
			'performance:r2',
			'terrain:early',
			'terrain:late',
			'terrain:unlisted'
		]);
	});
});
