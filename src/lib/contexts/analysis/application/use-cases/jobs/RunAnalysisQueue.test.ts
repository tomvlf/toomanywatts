// SPDX-License-Identifier: Apache-2.0
import { expect, it, vi } from 'vitest';
import { EventBus } from '$lib/shared-kernel/events';
import { fixedClock, ok, type ID } from '$lib/shared-kernel/types';
import {
	MemoryAnalysisJobRepository,
	MemoryAnalysisSettled,
	MemoryRecordingRepository
} from '../../../domain/memory';
import type { Recording } from '../../../domain/model';
import {
	ANALYSIS_VERSION,
	MAX_ATTEMPTS,
	PERFORMANCE_VERSION,
	pendingJob,
	type AnalysisJob
} from '../../../domain/jobs';
import { RunAnalysisQueue, type JobOutcome, type JobRunner } from './RunAnalysisQueue';

const now = 5_000;

function setup(
	sources: { performance: ID[]; terrain: ID[] },
	jobs: AnalysisJob[] = [],
	outcome: JobOutcome = 'analyzed',
	recordings: Recording[] = []
) {
	const order: string[] = [];
	const repo = new MemoryAnalysisJobRepository(() => sources, jobs);
	// Like AnalyzeRecording, an analyzed performance job is stored as done by the runner itself.
	const finish = (id: ID) =>
		repo.apply({
			upsert: [
				{ ...pendingJob('performance', id, now), state: 'done', version: PERFORMANCE_VERSION }
			],
			remove: []
		});
	const runner = (kind: string) =>
		vi.fn<JobRunner>(async (id) => {
			order.push(`${kind}:${id}`);
			if (kind === 'performance' && outcome === 'analyzed') await finish(id);
			return ok(outcome);
		});
	const run = { performance: runner('performance'), terrain: runner('terrain') };
	const bus = new EventBus();
	const drained = vi.fn();
	const progress = vi.fn();
	bus.on('AnalysisQueueDrained', drained);
	bus.on('AnalysisProgress', progress);
	const queue = RunAnalysisQueue({
		jobs: repo,
		recordings: new MemoryRecordingRepository(recordings),
		run,
		clock: fixedClock(now),
		bus,
		pauseBetween: async () => {}
	});
	return { repo, run, order, queue, drained, progress, finish };
}

it('analyzes every stored recording before any track, one at a time, and reports progress', async () => {
	const { repo, order, queue, drained, progress } = setup({
		performance: ['r1', 'r2'],
		terrain: ['t1']
	});
	await queue.kick();
	expect(order).toEqual(['performance:r1', 'performance:r2', 'terrain:t1']);
	expect(progress).toHaveBeenLastCalledWith({ done: 3, remaining: 0 });
	expect(drained).toHaveBeenCalledExactlyOnceWith({
		analyzed: 3,
		recordings: 2,
		failed: 0,
		remaining: 0,
		error: null
	});
	// Performance stores its own finished job with the result; terrain is marked by the queue.
	expect(repo.rows().find((job) => job.id === 'terrain:t1')).toMatchObject({
		state: 'done',
		version: ANALYSIS_VERSION
	});
});

it('shares one run between concurrent kicks and picks up work added meanwhile', async () => {
	const sources = { performance: ['r1'], terrain: [] as ID[] };
	const { order, queue, run, finish } = setup(sources);
	run.performance.mockImplementationOnce(async (id) => {
		order.push(`performance:${id}`);
		await finish(id);
		sources.performance.push('r2');
		void queue.kick();
		return ok('analyzed');
	});
	await Promise.all([queue.kick(), queue.kick()]);
	expect(order).toEqual(['performance:r1', 'performance:r2']);
});

it('holds after the current job while paused and continues when every reason is released', async () => {
	const { order, queue, run, finish } = setup({ performance: ['r1', 'r2'], terrain: [] });
	run.performance.mockImplementationOnce(async (id) => {
		order.push(`performance:${id}`);
		await finish(id);
		queue.pause('ride');
		return ok('analyzed');
	});
	await queue.kick();
	expect(order).toEqual(['performance:r1']);
	queue.pause('import');
	queue.resume('ride');
	await queue.kick();
	expect(order).toEqual(['performance:r1']);
	queue.resume('import');
	await vi.waitFor(() => expect(order).toEqual(['performance:r1', 'performance:r2']));
});

it('retries a failing job on later runs and stops after the last attempt, keeping the reason', async () => {
	const { repo, queue, run, drained } = setup({ performance: ['bad'], terrain: [] });
	run.performance.mockResolvedValue({ ok: false, error: 'Invalid sample or time order.' });
	for (let attempt = 0; attempt < MAX_ATTEMPTS + 1; attempt++) await queue.kick();
	expect(run.performance).toHaveBeenCalledTimes(MAX_ATTEMPTS);
	expect(drained).toHaveBeenLastCalledWith({
		analyzed: 0,
		recordings: 0,
		failed: 1,
		remaining: 0,
		error: null
	});
	expect(await queue.status()).toEqual({
		ok: true,
		value: {
			pending: 0,
			failed: [{ kind: 'performance', targetId: 'bad', lastError: 'Invalid sample or time order.' }]
		}
	});
	expect(await queue.retryFailed()).toEqual({ ok: true, value: 1 });
	expect(repo.rows()[0]).toMatchObject({ state: 'pending', attempts: 0, lastError: null });
});

it('drops the job of a target that disappeared and leaves a deferred one pending', async () => {
	const missing = setup({ performance: ['gone'], terrain: [] }, [], 'missing');
	await missing.queue.kick();
	expect(missing.repo.rows()).toEqual([]);
	const deferred = setup({ performance: [], terrain: ['recording'] }, [], 'deferred');
	await deferred.queue.kick();
	expect(deferred.repo.rows()).toEqual([pendingJob('terrain', 'recording', now)]);
});

it('counts a recording whose stored results did not change as neither analyzed nor failed', async () => {
	const { queue, run, drained, order } = setup({ performance: ['summary'], terrain: [] });
	run.performance.mockImplementationOnce(async (id) => {
		order.push(`performance:${id}`);
		return ok('unchanged');
	});
	await queue.kick();
	expect(drained).toHaveBeenCalledWith({
		analyzed: 0,
		recordings: 0,
		failed: 0,
		remaining: 0,
		error: null
	});
});

it('reports a storage failure instead of draining silently', async () => {
	const { repo, queue, drained, order } = setup({ performance: ['r1'], terrain: [] });
	vi.spyOn(repo, 'sources').mockResolvedValue({ ok: false, error: 'Storage blocked.' });
	await queue.kick();
	expect(order).toEqual([]);
	expect(drained).toHaveBeenCalledWith({
		analyzed: 0,
		recordings: 0,
		failed: 0,
		remaining: 0,
		error: 'Storage blocked.'
	});
});

it('requeues finished recordings after a threshold change and runs them on the next kick', async () => {
	const finished: AnalysisJob = {
		...pendingJob('performance', 'r1', 0),
		state: 'done',
		version: PERFORMANCE_VERSION,
		sport: 'ride',
		recordedAt: 2_000,
		thresholdSource: 'none'
	};
	const { queue, order } = setup({ performance: ['r1'], terrain: [] }, [finished]);
	await queue.kick();
	expect(order).toEqual([]);
	expect(await queue.requeueAfterThresholds('ride', 1_000)).toEqual({ ok: true, value: 1 });
	await queue.kick();
	expect(order).toEqual(['performance:r1']);
	expect(await queue.job('performance', 'r1')).toMatchObject({
		ok: true,
		value: { id: 'performance:r1' }
	});
});

it('adopts a recording the cockpit analyzed while saving, so only its track is analyzed', async () => {
	const saved: Recording = {
		id: 'ride',
		sport: 'ride',
		recordedAt: 3_000,
		analysis: {
			version: PERFORMANCE_VERSION,
			analyzedAt: 3_000,
			thresholdSource: 'session',
			thresholdEntryIds: []
		}
	};
	const { queue, order, repo } = setup(
		{ performance: ['ride', 'legacy'], terrain: ['track'] },
		[],
		'analyzed',
		[saved, { id: 'legacy', sport: 'ride' }]
	);
	expect(await queue.adoptSavedRecording('ride')).toEqual({ ok: true, value: true });
	expect(await queue.adoptSavedRecording('legacy')).toEqual({ ok: true, value: false });
	expect(repo.rows()).toEqual([
		expect.objectContaining({ id: 'performance:ride', state: 'done', thresholdSource: 'session' })
	]);
	await queue.kick();
	expect(order).toEqual(['performance:legacy', 'terrain:track']);
});

it('analyzes tracks in start order, not in the order their jobs were stored', async () => {
	// Job IDs carry random track IDs; the segment ledger depends on which track came first.
	const stored = ['t-c', 't-a', 't-b'].map((id) => pendingJob('terrain', id, 0));
	const { order, queue } = setup({ performance: [], terrain: ['t-a', 't-b', 't-c'] }, stored);
	await queue.kick();
	expect(order).toEqual(['terrain:t-a', 'terrain:t-b', 'terrain:t-c']);
});

it('recalculates every job of a kind after the running job, preparing first', async () => {
	const { order, queue, run } = setup({ performance: ['r1'], terrain: ['t1', 't2'] });
	await queue.kick();
	order.length = 0;
	let release!: () => void;
	run.terrain.mockImplementationOnce(async (id) => {
		order.push(`terrain:${id}`);
		await new Promise<void>((resolve) => (release = resolve));
		return ok('analyzed');
	});
	// The first recalculation starts the terrain jobs again; t1 is still running...
	expect(await queue.requeueAll(['terrain'])).toEqual(ok({ performance: 0, terrain: 2, named: 0 }));
	await vi.waitFor(() => expect(order).toEqual(['terrain:t1']));
	// ...when a second one that clears the ledger is asked for: it waits for t1.
	const second = queue.requeueAll(['terrain'], async () => {
		order.push('prepare');
		return ok(undefined);
	});
	await new Promise((resolve) => setTimeout(resolve, 0));
	expect(order).toEqual(['terrain:t1']);
	release();
	expect(await second).toEqual(ok({ performance: 0, terrain: 2, named: 0 }));
	await vi.waitFor(() =>
		expect(order).toEqual(['terrain:t1', 'prepare', 'terrain:t1', 'terrain:t2'])
	);
	expect(run.performance).toHaveBeenCalledTimes(1);
});

it('requeues nothing when preparing fails, and still resumes the queue', async () => {
	const { order, queue } = setup({ performance: ['r1'], terrain: [] });
	await queue.kick();
	order.length = 0;
	const result = await queue.requeueAll(['performance'], async () => ({
		ok: false,
		error: 'blocked'
	}));
	expect(result).toEqual({ ok: false, error: 'blocked' });
	await queue.kick();
	expect(order).toEqual([]);
	expect(await queue.requeueAll(['performance'])).toEqual(
		ok({ performance: 1, terrain: 0, named: 0 })
	);
	await vi.waitFor(() => expect(order).toEqual(['performance:r1']));
});

it('starts without comparing anything once settled, until something is written or a day passes', async () => {
	const jobs = new MemoryAnalysisJobRepository(() => ({ performance: [], terrain: [] }));
	const sources = vi.spyOn(jobs, 'sources');
	const settled = new MemoryAnalysisSettled();
	let time = now;
	const queue = RunAnalysisQueue({
		jobs,
		recordings: new MemoryRecordingRepository([]),
		run: {},
		clock: { now: () => time },
		bus: new EventBus(),
		settled,
		pauseBetween: async () => {}
	});
	await queue.start();
	await queue.start();
	expect(sources).toHaveBeenCalledTimes(1);
	settled.wrote();
	await queue.start();
	expect(sources).toHaveBeenCalledTimes(2);
	time += 86_400_000;
	await queue.start();
	expect(sources).toHaveBeenCalledTimes(3);
	// An import or a save always looks for work.
	await queue.kick();
	expect(sources).toHaveBeenCalledTimes(4);
});

it('checks again on the next start while work is left', async () => {
	const jobs = new MemoryAnalysisJobRepository(() => ({ performance: ['r1'], terrain: [] }));
	const settled = new MemoryAnalysisSettled();
	const run = vi.fn<JobRunner>(async () => ok('deferred'));
	const queue = RunAnalysisQueue({
		jobs,
		recordings: new MemoryRecordingRepository([]),
		run: { performance: run },
		clock: fixedClock(now),
		bus: new EventBus(),
		settled,
		pauseBetween: async () => {}
	});
	await queue.start();
	await queue.start();
	expect(run).toHaveBeenCalledTimes(2);
});
