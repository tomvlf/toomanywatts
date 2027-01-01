// SPDX-License-Identifier: Apache-2.0
/**
 * @file The list of background work. After an import or a ride, every activity is worked out one at a
 * time, so the phone stays usable.
 */

import { err, ok, type ClockPort, type ID, type Result } from '$lib/shared-kernel/types';
import type { EventBus } from '$lib/shared-kernel/events';
import type { SportId } from '$lib/shared-kernel/sports';
import type {
	AnalysisJobRepository,
	AnalysisSettled,
	RecordingRepository
} from '../../../domain/ports';
import {
	ANALYSIS_VERSION,
	PERFORMANCE_VERSION,
	NAMED_CLIMB_CATALOG_VERSION,
	failedAttempt,
	finishedPerformanceJob,
	jobId,
	reconcileJobs,
	requeueAll,
	requeueForThresholds,
	requeueRecordings,
	runOrder,
	summarizeJobs,
	type AnalysisJob,
	type AnalysisKind,
	type AnalysisStatus,
	type JobChanges
} from '../../../domain/jobs';
import '../../../domain/events';

/**
 * Analyzed and stored, finished without changing stored results, target gone, or not
 * ready yet (a track still being recorded).
 */
export type JobOutcome = 'analyzed' | 'unchanged' | 'missing' | 'deferred';
/** Run one kind of analysis for one recording or track, and say how it went. */
export type JobRunner = (targetId: ID) => Promise<Result<JobOutcome>>;

/** Why the queue is held; it continues once every reason is released. */
export type PauseReason = 'ride' | 'import';

/**
 * The background analysis queue that composition kicks after imports and saves; it pauses
 * during a ride, an import or a recalculation.
 */
export type AnalysisQueue = Readonly<{
	/** Reconcile with storage and run pending jobs; concurrent kicks share one run. */
	kick(): Promise<void>;
	/** At app start: kick unless nothing was written since the queue last had nothing to do. */
	start(): Promise<void>;
	/** Hold after the current job; kicks while held run on release. */
	pause(reason: PauseReason): void;
	/** Let the work go on, unless another reason still holds it. */
	resume(reason: PauseReason): void;
	/** Rerun recordings of a sport from a date on after its thresholds changed. */
	requeueAfterThresholds(sport: SportId, from: number): Promise<Result<number>>;
	/** Rerun the finished performance analysis of these recordings. */
	requeueRecordings(ids: readonly ID[]): Promise<Result<number>>;
	/**
	 * Adopt a recording the cockpit analyzed while saving, so the queue does not analyze
	 * it again. A recording without a current analysis marker is left to the queue.
	 */
	adoptSavedRecording(id: ID): Promise<Result<boolean>>;
	/**
	 * Run every job of the chosen kinds again. The queue holds and waits for the job in
	 * progress first, so it cannot finish over its own new job. Returns the jobs per kind.
	 */
	requeueAll(kinds: readonly AnalysisKind[]): Promise<Result<Record<AnalysisKind, number>>>;
	/** Give failed jobs a fresh set of attempts. */
	retryFailed(): Promise<Result<number>>;
	/** How much work is waiting, done or failed. */
	status(): Promise<Result<AnalysisStatus>>;
	/** Hold the queue, wait for the current job, run one change, then reconcile. */
	afterCurrent<T>(change: () => Promise<T>): Promise<T>;
	/** One target's job, or null before reconciliation has seen it. */
	job(kind: AnalysisKind, targetId: ID): Promise<Result<AnalysisJob | null>>;
}>;

/** The code versions a settled queue was checked with; the UTC day forces one full check a day. */
const settledVersion = (now: number) =>
	[
		ANALYSIS_VERSION,
		PERFORMANCE_VERSION,
		NAMED_CLIMB_CATALOG_VERSION,
		Math.floor(now / 86_400_000)
	].join(':');

/**
 * Run background analysis one job at a time, never in parallel, so a large import
 * cannot start hundreds of workers or race on the climb groups. Jobs live in
 * storage: a closed tab resumes on the next kick. Pending performance runs before
 * terrain so load history fills first, and terrain runs in track start order so the
 * climb groups do not depend on job IDs. Every failure keeps its reason.
 */
export function RunAnalysisQueue(deps: {
	/** Where the list of work is kept. */
	jobs: AnalysisJobRepository;
	/** Where the activities are kept. */
	recordings: RecordingRepository;
	/** What to do for each kind of work. */
	run: Partial<Readonly<Record<AnalysisKind, JobRunner>>>;
	/** The current time. */
	clock: ClockPort;
	/** Announces what happened. */
	bus: EventBus;
	/** Without it, every start compares all activities with their jobs. */
	settled?: AnalysisSettled;
	/** Let the browser paint and handle input between jobs. */
	pauseBetween: () => Promise<void>;
}): AnalysisQueue {
	/** Every hold has its own mark, so the end of one change never releases another. */
	const pauses = new Set<PauseReason | symbol>();
	let running: Promise<void> | null = null;
	let dirty = false;
	/** The job in progress, and whether what it reads changed after it began. */
	let current: AnalysisJob | null = null;
	let outdated = false;

	/** Stores changes to the job list; does nothing when there are none. */
	async function apply(changes: Parameters<AnalysisJobRepository['apply']>[0]) {
		if (!changes.upsert.length && !changes.remove.length) return ok(undefined);
		return deps.jobs.apply(changes);
	}

	/** Reconcile with storage and return the pending jobs in the order they run. */
	async function reconcile(): Promise<Result<AnalysisJob[]>> {
		const remember = deps.settled?.watch();
		const [sources, jobs] = await Promise.all([deps.jobs.sources(), deps.jobs.list()]);
		if (!sources.ok) return sources;
		if (!jobs.ok) return jobs;
		const changes = reconcileJobs(sources.value, jobs.value, deps.clock.now());
		const applied = await apply(changes);
		if (!applied.ok) return applied;
		const removed = new Set(changes.remove);
		const byId = new Map(jobs.value.filter((job) => !removed.has(job.id)).map((j) => [j.id, j]));
		for (const job of changes.upsert) byId.set(job.id, job);
		const pending = [...byId.values()].filter((job) => job.state === 'pending');
		if (!pending.length && !changes.remove.length)
			await remember?.(settledVersion(deps.clock.now()));
		return ok(runOrder(pending, sources.value));
	}

	/** Run one job and store its new state; returns whether it counted as analyzed. */
	async function runOne(job: AnalysisJob): Promise<Result<'analyzed' | 'failed' | 'other'>> {
		let outcome: Result<JobOutcome>;
		try {
			const runner = deps.run[job.kind];
			outcome = runner ? await runner(job.targetId) : err(`No analysis runner for ${job.kind}.`);
		} catch (error) {
			outcome = err(String(error));
		}
		const now = deps.clock.now();
		if (!outcome.ok) {
			const next = failedAttempt(job, outcome.error, now);
			const saved = await apply({ upsert: [next], remove: [] });
			if (!saved.ok) return saved;
			return ok(next.state === 'failed' ? 'failed' : 'other');
		}
		if (outcome.value === 'missing') {
			const saved = await apply({ upsert: [], remove: [job.id] });
			return saved.ok ? ok('other') : saved;
		}
		// Deferred jobs wait; unchanged ones were already stored as done by their runner.
		if (outcome.value === 'deferred' || outcome.value === 'unchanged') return ok('other');
		// Performance stores its finished job with the result; terrain/named are marked here.
		if (job.kind === 'terrain' || job.kind === 'named') {
			const saved = await apply({
				upsert: [
					{
						...job,
						state: 'done',
						version: ANALYSIS_VERSION,
						attempts: 0,
						lastError: null,
						updatedAt: now,
						...(job.kind === 'named' ? { catalogVersion: NAMED_CLIMB_CATALOG_VERSION } : {})
					}
				],
				remove: []
			});
			if (!saved.ok) return saved;
		}
		return ok('analyzed');
	}

	/**
	 * Queue finished jobs again. The job in progress counts as finished here: it may have read
	 * the old values already, so it runs once more after it ends.
	 */
	async function rerun(
		choose: (jobs: readonly AnalysisJob[]) => JobChanges
	): Promise<Result<number>> {
		const jobs = await deps.jobs.list();
		if (!jobs.ok) return jobs;
		const changes = choose(
			jobs.value.map((job) => (job.id === current?.id ? { ...job, state: 'done' as const } : job))
		);
		// A first analysis does not know its sport and date yet, so it cannot tell: run it again.
		const undecided = current?.kind === 'performance' && current.sport === undefined;
		if (undecided || changes.upsert.some((job) => job.id === current?.id)) outdated = true;
		const applied = await apply(changes);
		return applied.ok ? ok(changes.upsert.length) : applied;
	}

	/** Works through the waiting jobs one at a time until none are left. */
	async function drain() {
		let analyzed = 0;
		let recordings = 0;
		let failed = 0;
		let processed = 0;
		let error: string | null = null;
		let remaining = 0;
		do {
			dirty = false;
			const reconciled = await reconcile();
			if (!reconciled.ok) {
				error = reconciled.error;
				break;
			}
			const pending = reconciled.value;
			remaining = pending.length;
			for (const job of pending) {
				if (pauses.size) {
					dirty = true;
					break;
				}
				current = job;
				outdated = false;
				const result = await runOne(job).finally(() => (current = null));
				if (!result.ok) {
					error = result.error;
					break;
				}
				if (result.value === 'analyzed') {
					analyzed++;
					if (job.kind === 'performance') recordings++;
				}
				if (result.value === 'failed') failed++;
				if (outdated) {
					// It was analyzed with the old values, and stored as done after the change.
					const again = await rerun((jobs) =>
						requeueRecordings(jobs, [job.targetId], deps.clock.now())
					);
					if (!again.ok) {
						error = again.error;
						break;
					}
					dirty = true;
				}
				processed++;
				remaining--;
				deps.bus.emit('AnalysisProgress', { done: processed, remaining });
				await deps.pauseBetween();
			}
			if (error) break;
		} while (dirty && !pauses.size);
		if (processed || error)
			deps.bus.emit('AnalysisQueueDrained', { analyzed, recordings, failed, remaining, error });
	}

	const queue: AnalysisQueue = {
		/** Starts the queue; while it is paused, only remembers that there is work. */
		kick() {
			if (pauses.size) {
				dirty = true;
				return Promise.resolve();
			}
			if (running) {
				dirty = true;
				return running;
			}
			running = drain().finally(() => (running = null));
			return running;
		},
		/** Starts the queue when the app opens, unless everything is already worked out. */
		async start() {
			if (await deps.settled?.holds(settledVersion(deps.clock.now()))) return;
			return queue.kick();
		},
		/** Holds the queue, for example during a ride. Every reason must be lifted again. */
		pause(reason) {
			pauses.add(reason);
		},
		/** Lifts one reason; the queue goes on when no reason is left. */
		resume(reason) {
			pauses.delete(reason);
			if (!pauses.size && dirty) void queue.kick();
		},
		/** Works activities out again after the athlete changed a threshold, from that day on. */
		async requeueAfterThresholds(sport, from) {
			return rerun((jobs) => requeueForThresholds(jobs, sport, from, deps.clock.now()));
		},
		/** Works these activities out again. */
		async requeueRecordings(ids) {
			return rerun((jobs) => requeueRecordings(jobs, ids, deps.clock.now()));
		},
		/** Adds the jobs for an activity that was just saved. */
		async adoptSavedRecording(id) {
			let recording;
			try {
				recording = await deps.recordings.get(id);
			} catch (error) {
				return err(`Cannot read the saved recording: ${String(error)}`);
			}
			const marker = recording?.analysis;
			if (!recording || marker?.version !== PERFORMANCE_VERSION) return ok(false);
			const job = finishedPerformanceJob(
				id,
				{
					sport: recording.sport ?? 'ride',
					recordedAt: recording.recordedAt ?? null,
					thresholdSource: marker.thresholdSource
				},
				deps.clock.now()
			);
			const applied = await apply({ upsert: [job], remove: [] });
			return applied.ok ? ok(true) : applied;
		},
		/** Works everything out again, after the job in progress has ended. */
		async requeueAll(kinds) {
			const hold = Symbol('recalculate');
			pauses.add(hold);
			try {
				// Paused, the drain stops after its current job; wait for that one to finish.
				if (running) await running;
				const jobs = await deps.jobs.list();
				if (!jobs.ok) return jobs;
				const changes = requeueAll(jobs.value, kinds, deps.clock.now());
				const applied = await apply(changes);
				if (!applied.ok) return applied;
				const counts = { performance: 0, terrain: 0, named: 0 };
				for (const job of changes.upsert) counts[job.kind]++;
				return ok(counts);
			} finally {
				pauses.delete(hold);
				// Targets without a job yet are found by the reconciliation this kick starts.
				dirty = true;
				void queue.kick();
			}
		},
		/** Tries the failed jobs again. */
		async retryFailed() {
			const jobs = await deps.jobs.list();
			if (!jobs.ok) return jobs;
			const now = deps.clock.now();
			const upsert = jobs.value
				.filter((job) => job.state === 'failed')
				.map((job) => ({
					...job,
					state: 'pending' as const,
					attempts: 0,
					lastError: null,
					updatedAt: now
				}));
			const applied = await apply({ upsert, remove: [] });
			return applied.ok ? ok(upsert.length) : applied;
		},
		/** How many jobs wait, run or failed. */
		async status() {
			const jobs = await deps.jobs.unfinished();
			return jobs.ok ? ok(summarizeJobs(jobs.value)) : jobs;
		},
		/** Run a storage change while analysis is held, then start reconciliation. */
		async afterCurrent<T>(change: () => Promise<T>): Promise<T> {
			const hold = Symbol('recalculate');
			pauses.add(hold);
			try {
				if (running) await running;
				return await change();
			} finally {
				pauses.delete(hold);
				dirty = true;
				void queue.kick();
			}
		},
		/** The state of one job. */
		async job(kind, targetId) {
			const jobs = await deps.jobs.list();
			if (!jobs.ok) return jobs;
			return ok(jobs.value.find((job) => job.id === jobId(kind, targetId)) ?? null);
		}
	};
	return queue;
}
