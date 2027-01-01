// SPDX-License-Identifier: Apache-2.0
/**
 * @file Estimates the FTP from the best 20 minutes of the saved rides.
 */

import { err, ok, type ClockPort, type ID, type Result } from '$lib/shared-kernel/types';
import { isBelievable } from '$lib/shared-kernel/believable-date';
import type { EventBus } from '$lib/shared-kernel/events';
import {
	SPORTS,
	getSport,
	sportId,
	type SportId,
	type SportRegistry
} from '$lib/shared-kernel/sports';
import type { Recording } from '../../../domain/model';
import { summarizeRecording, type RecordingSummary } from '../../../domain/recording-summary';
import type {
	AnalysisJobRepository,
	RecordingRepository,
	ThresholdHistoryRepository
} from '../../../domain/ports';
import {
	estimateFtpHistory,
	ftpEstimateChanges,
	raiseFtp,
	type FtpEstimateChanges,
	type TwentyMinuteEffort
} from '../../../domain/ftp-estimate';
import { resolveThresholds, type ThresholdEntry } from '../../../domain/thresholds';
import '../../../domain/events';

/** One ride's 20-minute best, known before its analysis ran (decoded on import). */
export type KnownEffort = TwentyMinuteEffort & Readonly<{ sport: SportId }>;

/** One sport's estimated history after a run: entries changed, and the FTP in effect now. */
export type FtpEstimateOutcome = Readonly<{ sport: SportId; changed: number; ftp: number | null }>;

/** Part of the message while rides still wait for their analysis. */
const NOT_ANALYZED = 'not analyzed yet';
/** Whether an estimate only waits for the analysis, after which the app estimates again by itself. */
export const waitsForAnalysis = (error: string) => error.includes(NOT_ANALYZED);

/** What this needs from the outside. */
type Deps = Readonly<{
	/** Where the activities are kept. */
	recordings: RecordingRepository;
	/** Where the thresholds are kept. */
	thresholds: ThresholdHistoryRepository;
	/** The current time. */
	clock: ClockPort;
	/** Announces what happened. */
	bus: EventBus;
	/** Failed performance jobs mark rides whose 20-minute best can never be known. */
	jobs: Pick<AnalysisJobRepository, 'list'>;
	/** The known sports. */
	registry?: SportRegistry;
}>;

/** The stored 20-minute best of a summary; simulations and rides with an impossible date never count. */
function storedEffort(row: RecordingSummary, now: number): KnownEffort | null {
	if (row.simulated || !isBelievable(row.recordedAt, now)) return null;
	return {
		recordingId: row.id,
		sport: sportId(row.sport ?? 'ride'),
		at: row.recordedAt,
		watts: row.bestTwentyMinuteWatts
	};
}

/** Write one sport's changes, announcing one rescoring from the earliest changed date. */
async function apply(
	deps: Deps,
	sport: SportId,
	changes: FtpEstimateChanges,
	raised: boolean
): Promise<Result<FtpEstimateOutcome>> {
	for (const entry of changes.save) {
		const saved = await deps.thresholds.save(entry);
		if (!saved.ok) return saved;
	}
	for (const id of changes.remove) {
		const removed = await deps.thresholds.remove(id);
		if (!removed.ok) return removed;
	}
	let entries: ThresholdEntry[];
	try {
		entries = await deps.thresholds.list();
	} catch (error) {
		return err(`Cannot read your threshold history: ${String(error)}`);
	}
	const ftp = resolveThresholds(entries, sport, deps.clock.now()).thresholds.ftp ?? null;
	const changed = changes.save.length + changes.remove.length;
	if (changes.from !== null) {
		deps.bus.emit('ThresholdsChanged', { sport, from: changes.from });
		deps.bus.emit('FtpEstimated', { sport, changed, ftp, raised });
	}
	return ok({ sport, changed, ftp });
}

/**
 * Rebuild the estimated FTP history of every watts sport from all stored rides plus the
 * efforts decoded on import, which are not analyzed yet. Runs before the analysis
 * queue resumes after an import, so each new ride is scored once, against the FTP of
 * its own date. Typed FTPs are never touched; earlier estimates are replaced. A ride
 * of a watts sport that is neither analyzed, failed, nor among the given efforts has an
 * unknown 20-minute best, so nothing is estimated rather than replacing estimates from
 * part of the rides.
 */
export function EstimateFtpHistory(deps: Deps) {
	return async (
		input: { efforts?: readonly KnownEffort[] } = {}
	): Promise<Result<FtpEstimateOutcome[]>> => {
		let rows: RecordingSummary[];
		let entries: ThresholdEntry[];
		try {
			[rows, entries] = await Promise.all([deps.recordings.summaries(), deps.thresholds.list()]);
		} catch (error) {
			return err(`Cannot read your activities and thresholds: ${String(error)}`);
		}
		const now = deps.clock.now();
		const efforts = new Map<ID, KnownEffort>();
		for (const row of rows) {
			const effort = storedEffort(row, now);
			if (effort) efforts.set(effort.recordingId, effort);
		}
		for (const effort of input.efforts ?? [])
			if (isBelievable(effort.at, now)) efforts.set(effort.recordingId, effort);
		const registry = deps.registry ?? SPORTS;
		/** True when a sport is measured in watts; only then can there be an FTP. */
		const watts = (sport: SportId) => {
			const found = getSport(sport, registry);
			return found.ok && found.value.unit === 'watts';
		};
		const jobs = await deps.jobs.list();
		if (!jobs.ok) return jobs;
		// A ride whose analysis failed has no known 20-minute best and never will, so it
		// counts as a ride without one instead of blocking every estimate.
		const failed = new Set(
			jobs.value
				.filter((job) => job.kind === 'performance' && job.state === 'failed')
				.map((job) => job.targetId)
		);
		const given = new Set((input.efforts ?? []).map((effort) => effort.recordingId));
		const unknown = rows.filter(
			(row) =>
				!row.simulated &&
				typeof row.recordedAt === 'number' &&
				!row.analysis &&
				watts(sportId(row.sport ?? 'ride')) &&
				!given.has(row.id) &&
				!failed.has(row.id)
		).length;
		if (unknown)
			return err(
				`${unknown} ${unknown === 1 ? 'ride is' : 'rides are'} ${NOT_ANALYZED}. Estimate FTP again once the analysis has finished.`
			);
		const outcomes: FtpEstimateOutcome[] = [];
		for (const sport of Object.values(registry)) {
			if (sport.unit !== 'watts') continue;
			const own = [...efforts.values()].filter((effort) => effort.sport === sport.id);
			const history = entries.filter((entry) => sportId(entry.sport) === sport.id);
			const changes = ftpEstimateChanges(
				sport.id,
				estimateFtpHistory(own, history),
				history,
				now,
				'replace'
			);
			const applied = await apply(deps, sport.id, changes, false);
			if (!applied.ok) return applied;
			outcomes.push(applied.value);
		}
		return ok(outcomes);
	};
}

/**
 * After a ride is saved, raise its sport's FTP when the ride's 20-minute best supports
 * a higher one than the FTP in effect that day; the new estimate is dated that day and
 * becomes the current FTP. A lower or equal effort changes nothing. Null when nothing
 * was raised: a simulation, a sport without watts, or no 20-minute effort.
 */
export function RaiseFtpFromRecording(deps: Deps) {
	return async (recordingId: ID): Promise<Result<FtpEstimateOutcome | null>> => {
		let row: Recording | undefined;
		let entries: ThresholdEntry[];
		try {
			[row, entries] = await Promise.all([
				deps.recordings.get(recordingId),
				deps.thresholds.list()
			]);
		} catch (error) {
			return err(`Cannot read the ride and thresholds: ${String(error)}`);
		}
		const effort = row ? storedEffort(summarizeRecording(row), deps.clock.now()) : null;
		if (!effort) return ok(null);
		const sport = getSport(effort.sport, deps.registry ?? SPORTS);
		if (!sport.ok || sport.value.unit !== 'watts') return ok(null);
		const history = entries.filter((entry) => sportId(entry.sport) === sport.value.id);
		const raise = raiseFtp(effort, history);
		if (!raise) return ok(null);
		const changes = ftpEstimateChanges(sport.value.id, [raise], history, deps.clock.now(), 'add');
		if (changes.from === null) return ok(null);
		return apply(deps, sport.value.id, changes, true);
	};
}
