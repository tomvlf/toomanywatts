// SPDX-License-Identifier: Apache-2.0
/**
 * @file Keeps track of which activities still have to be worked out.
 */

import type { ID } from '$lib/shared-kernel/types';
import { sportId, type SportId } from '$lib/shared-kernel/sports';

/**
 * Version of the stored analysis. Raising it makes every finished job stale, so the
 * next reconciliation analyzes all history again with the improved code.
 * 2: climbs no longer include an altimeter reset during a stop.
 */
export const ANALYSIS_VERSION = 2;
/**
 * Version of the stored performance analysis alone, at least ANALYSIS_VERSION. Raising it
 * reruns every recording but leaves terrain alone. 2: stored measured summary.
 * 3: stored heart rate curve and steady power/heart rate stretches.
 * 4: stored steady hill-adjusted speed/heart rate stretches for pace sports.
 * 5: load, zones and curves count seconds instead of samples, imported runs get their grade
 * from the track, and moving time and ascent leave out stops and altitude noise.
 * 6: stored peak heart rate; heart rate load from the heart rate reserve when it is known.
 * 7: decoupling from normalized power or hill-adjusted speed, and ascent of tracks recorded
 * by the phone only from rises of 10 m or more.
 * 8: swimming load from active pool lengths and distance efforts from those lengths.
 */
export const PERFORMANCE_VERSION = Math.max(ANALYSIS_VERSION, 8);
/** The version a finished job of this kind must carry to count as current. */
export const jobVersion = (kind: 'performance' | 'terrain') =>
	kind === 'performance' ? PERFORMANCE_VERSION : ANALYSIS_VERSION;
/** A job that failed this many times stops retrying until the athlete asks again. */
export const MAX_ATTEMPTS = 3;
/** Named-analysis release; bump when matching logic or shipped catalog data changes. */
export const NAMED_CLIMB_CATALOG_VERSION = '10';

/** Performance analyzes a recording's samples; terrain analyzes a saved track. */
export type AnalysisKind = 'performance' | 'terrain' | 'named';
/** Where an analyzed recording's thresholds came from. */
export type ThresholdSource = 'session' | 'history' | 'none';

/**
 * The analysis state of one recording or track. Pending work survives a closed tab:
 * the next start continues from these rows. Jobs are derived bookkeeping; the stored
 * recordings and tracks stay the source of truth for what exists.
 */
export type AnalysisJob = Readonly<{
	/** `${kind}:${targetId}` */
	id: ID;
	/** What kind of work it is. */
	kind: AnalysisKind;
	/** Recording ID for performance, track ID for terrain. */
	targetId: ID;
	/** Whether it waits, is done or has failed. */
	state: 'pending' | 'done' | 'failed';
	/** The version that produced a done job (PERFORMANCE_VERSION for performance); 0 before any run. */
	version: number;
	/** How many times it was tried. */
	attempts: number;
	/** What went wrong the last time; null when nothing did. */
	lastError: string | null;
	/** When this row last changed, in Unix milliseconds. */
	updatedAt: number;
	/** Performance jobs record these when done, so a threshold change finds them. */
	sport?: SportId;
	/** When the activity was, in Unix milliseconds; null when unknown. */
	recordedAt?: number | null;
	/** Where its thresholds came from. */
	thresholdSource?: ThresholdSource;
	/** With which list of known climbs it was compared. */
	catalogVersion?: string;
}>;

/**
 * Keys of the stored recordings and saved-or-in-progress tracks analysis covers. Tracks
 * come in start order (undated rows last), because the climb groups depend on it:
 * the first ride up a hill starts its group, and later rides join it.
 */
export type AnalysisSources = Readonly<{
	/** Activities to work out. */
	performance: readonly ID[];
	/** Tracks to search for climbs. */
	terrain: readonly ID[];
	/** Tracks to compare with the known climbs. */
	named?: readonly ID[];
}>;
/** Rows to write and job IDs to delete, applied in one transaction. */
export type JobChanges = Readonly<{ upsert: readonly AnalysisJob[]; remove: readonly ID[] }>;

/** The stored job ID for one kind of analysis on one target: `<kind>:<targetId>`. */
export const jobId = (kind: AnalysisKind, targetId: ID) => `${kind}:${targetId}`;

/** A job that waits for its first run, or for a rerun after a change. */
export function pendingJob(kind: AnalysisKind, targetId: ID, now: number): AnalysisJob {
	return {
		id: jobId(kind, targetId),
		kind,
		targetId,
		state: 'pending',
		version: 0,
		attempts: 0,
		lastError: null,
		updatedAt: now
	};
}

/** The finished job of an analyzed recording, with what a threshold change needs to find it. */
export function finishedPerformanceJob(
	targetId: ID,
	details: Readonly<{
		/** The sport. */
		sport: SportId;
		/** When the activity was, in Unix milliseconds; null when unknown. */
		recordedAt: number | null;
		/** Where its thresholds came from. */
		thresholdSource: ThresholdSource;
	}>,
	now: number
): AnalysisJob {
	return {
		id: jobId('performance', targetId),
		kind: 'performance',
		targetId,
		state: 'done',
		version: PERFORMANCE_VERSION,
		attempts: 0,
		lastError: null,
		updatedAt: now,
		sport: sportId(details.sport),
		recordedAt: details.recordedAt,
		thresholdSource: details.thresholdSource
	};
}

/**
 * Bring the jobs in line with what is stored: every recording and track gets a job,
 * finished jobs from an older ANALYSIS_VERSION (PERFORMANCE_VERSION) run again, and jobs whose recording
 * or track is gone are dropped. Failed jobs stay failed until retried explicitly.
 */
export function reconcileJobs(
	sources: AnalysisSources,
	jobs: readonly AnalysisJob[],
	now: number
): JobChanges {
	const byId = new Map(jobs.map((job) => [job.id, job]));
	const wanted = new Set<ID>();
	const upsert: AnalysisJob[] = [];
	for (const kind of ['performance', 'terrain', 'named'] as const) {
		for (const targetId of (sources[kind] ?? []) as readonly ID[]) {
			const id = jobId(kind, targetId);
			wanted.add(id);
			const job = byId.get(id);
			if (!job) upsert.push(pendingJob(kind, targetId, now));
			else if (
				job.state === 'done' &&
				(kind === 'named'
					? job.catalogVersion !== NAMED_CLIMB_CATALOG_VERSION
					: job.version < jobVersion(kind))
			)
				upsert.push({ ...job, state: 'pending', attempts: 0, lastError: null, updatedAt: now });
		}
	}
	const remove = jobs.filter((job) => !wanted.has(job.id)).map((job) => job.id);
	return { upsert, remove };
}

/**
 * The order pending jobs run in: performance first, so load history fills before terrain,
 * then terrain in the sources' track start order, so a rerun of every track builds the
 * same climb groups as a fresh analysis would. Jobs the sources do not list (not yet
 * reconciled) run last; the sort is stable within each group.
 */
export function runOrder(pending: readonly AnalysisJob[], sources: AnalysisSources): AnalysisJob[] {
	const rank = new Map(sources.terrain.map((id, index) => [id, index]));
	/** The place of a job in the queue: activity numbers first, then the tracks in their order. */
	const position = (job: AnalysisJob) =>
		job.kind === 'performance'
			? -2
			: job.kind === 'terrain'
				? (rank.get(job.targetId) ?? rank.size)
				: (rank.get(job.targetId) ?? rank.size) + rank.size + 1;
	return [...pending].sort((a, b) => position(a) - position(b));
}

/**
 * Performance jobs whose thresholds may change after an edit to one sport's history,
 * starting at `from`. Recordings with their own session thresholds keep them; undated
 * recordings never take history thresholds.
 */
export function requeueForThresholds(
	jobs: readonly AnalysisJob[],
	sport: SportId,
	from: number,
	now: number
): JobChanges {
	const key = sportId(sport);
	const upsert = jobs
		.filter(
			(job) =>
				job.kind === 'performance' &&
				job.state !== 'pending' &&
				job.thresholdSource !== 'session' &&
				job.sport !== undefined &&
				sportId(job.sport) === key &&
				typeof job.recordedAt === 'number' &&
				job.recordedAt >= from
		)
		.map((job) => ({
			...job,
			state: 'pending' as const,
			attempts: 0,
			lastError: null,
			updatedAt: now
		}));
	return { upsert, remove: [] };
}

/**
 * Finished performance jobs of these recordings run again. Failed ones stay failed: rerunning
 * them after every pass would never end.
 */
export function requeueRecordings(
	jobs: readonly AnalysisJob[],
	ids: readonly ID[],
	now: number
): JobChanges {
	const wanted = new Set(ids);
	const upsert = jobs
		.filter((job) => job.kind === 'performance' && job.state === 'done' && wanted.has(job.targetId))
		.map((job) => ({
			...job,
			state: 'pending' as const,
			attempts: 0,
			lastError: null,
			updatedAt: now
		}));
	return { upsert, remove: [] };
}

/**
 * Every job of the chosen kinds runs again from a fresh set of attempts: done, failed and
 * already pending ones alike, so a recalculation also retries what had given up.
 */
export function requeueAll(
	jobs: readonly AnalysisJob[],
	kinds: readonly AnalysisKind[],
	now: number
): JobChanges {
	const upsert = jobs
		.filter((job) => kinds.includes(job.kind))
		.map((job) => ({
			...job,
			state: 'pending' as const,
			attempts: 0,
			lastError: null,
			updatedAt: now
		}));
	return { upsert, remove: [] };
}

/** Record one failed attempt; the last allowed attempt leaves the job failed. */
export function failedAttempt(job: AnalysisJob, error: string, now: number): AnalysisJob {
	const attempts = job.attempts + 1;
	return {
		...job,
		state: attempts >= MAX_ATTEMPTS ? 'failed' : 'pending',
		attempts,
		lastError: error,
		updatedAt: now
	};
}

/** Counts for the status line; failures keep their reasons. */
export type AnalysisStatus = Readonly<{
	/** How many pieces of work are waiting. */
	pending: number;
	/** The work that failed, and why. */
	failed: readonly Pick<AnalysisJob, 'kind' | 'targetId' | 'lastError'>[];
}>;

/** Count pending jobs and list failed ones, for the analysis status the app shows. */
export function summarizeJobs(jobs: readonly AnalysisJob[]): AnalysisStatus {
	return {
		pending: jobs.filter((job) => job.state === 'pending').length,
		failed: jobs
			.filter((job) => job.state === 'failed')
			.map(({ kind, targetId, lastError }) => ({ kind, targetId, lastError }))
	};
}
