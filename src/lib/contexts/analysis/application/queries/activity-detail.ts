// SPDX-License-Identifier: Apache-2.0
/**
 * @file Collects what the page of one activity shows.
 */

import { err, ok, type ID, type Result } from '$lib/shared-kernel/types';
import {
	SPORTS,
	getSport,
	sportId,
	type SportDescriptor,
	type SportRegistry
} from '$lib/shared-kernel/sports';
import { trainedMinutes } from '../../domain/activity-summary';
import type { RecordingRepository, ThresholdHistoryRepository } from '../../domain/ports';
import type { Recording } from '../../domain/model';
import { recordedBetween, type RecordingSummary } from '../../domain/recording-summary';
import {
	CURVE_WINDOW_DAYS,
	calculationNotes,
	curveComparison,
	earlierRides,
	neighbours,
	powerBands,
	type ActivityNeighbour,
	type CalculationNotes,
	type CurveRow,
	type EarlierRide,
	type PowerBands
} from '../../domain/activity-detail';

import { guessSessionRpe } from '../../domain/rpe-estimate';
export { CURVE_WINDOW_DAYS, EARLIER_RIDES } from '../../domain/activity-detail';
export type {
	ActivityNeighbour,
	CalculationNotes,
	CurveRow,
	EarlierRide,
	PowerBand,
	PowerBands,
	UsedThreshold
} from '../../domain/activity-detail';

/**
 * Everything the activity page shows about one saved activity, read from stored summaries
 * only: the samples stay in their own store. Missing measurements stay null.
 */
export type ActivityDetailDto = Readonly<{
	/** The activity. */
	recording: Recording;
	/** Null when the registry no longer knows the stored sport; its ID is kept on the recording. */
	sport: SportDescriptor | null;
	/** Measured seconds; paused or missed ticks add none. */
	activeSeconds: number | null;
	/** Time spent at each power; null when unknown. */
	powerBands: PowerBands | null;
	/** Null with `notesError` when the threshold history could not be read. */
	notes: CalculationNotes | null;
	/** Why the notes are missing; null when they are there. */
	notesError: string | null;
	/** The activity before this one; null for the first. */
	older: ActivityNeighbour | null;
	/** The activity after this one; null for the last. */
	newer: ActivityNeighbour | null;
	/** The power curve beside the best of the 42 days before; null without a curve. */
	curve: CurveRow[] | null;
	/** A first CR-10 guess for the effort rating from intensity; null without load. Never saved here. */
	rpeGuess: number | null;
}>;

/** Measured minutes above 105% of threshold: the exact span if stored, else the Z5+ band. */
const highZoneMinutes = (recording: Recording) => {
	const seconds = recording.performance?.measuredHighZone?.seconds;
	if (typeof seconds === 'number') return seconds / 60;
	return recording.z5plusMinutes ?? recording.performance?.zoneMinutes?.z5plus ?? null;
};

/**
 * Resolve one activity for its detail page, distinguishing a missing local activity from
 * unreadable storage. An unreadable threshold history only costs the calculation notes.
 */
export const readActivityDetail =
	(
		recordings: RecordingRepository,
		thresholds: Pick<ThresholdHistoryRepository, 'list'>,
		registry: SportRegistry = SPORTS
	) =>
	async (id: ID): Promise<Result<ActivityDetailDto>> => {
		let recording: Recording | undefined;
		let all: RecordingSummary[];
		let compared: Recording[];
		try {
			recording = await recordings.get(id);
			if (!recording) return err('Activity not found.');
			all = await recordings.summaries();
			// Only the curves of the weeks it is compared with, not of the whole history.
			const at = recording.performance?.powerCurve?.length ? recording.recordedAt : null;
			const window =
				at == null
					? []
					: recordedBetween(all, sportId(recording.sport), at - CURVE_WINDOW_DAYS * 86_400_000, at);
			compared = await recordings.many(window.map((row) => row.id));
		} catch (error) {
			return err(`Cannot read activity: ${String(error)}`);
		}
		const known = getSport(sportId(recording.sport), registry);
		let notes: CalculationNotes | null = null;
		let notesError: string | null = null;
		try {
			const history =
				recording.analysis?.thresholdSource === 'history' ? await thresholds.list() : [];
			notes = calculationNotes(recording, history);
		} catch (error) {
			notesError = `Cannot read your threshold history: ${String(error)}`;
		}
		const minutes = trainedMinutes(recording);
		return ok({
			recording,
			sport: known.ok ? known.value : null,
			activeSeconds: minutes == null ? null : Math.round(minutes * 60),
			powerBands: powerBands(recording),
			notes,
			notesError,
			...neighbours(all, recording.id),
			curve: curveComparison(compared, recording),
			rpeGuess: guessSessionRpe(
				recording.tss ?? recording.performance?.tss,
				// The load counts every recorded second, so it is weighed against the whole duration.
				recording.durationMinutes,
				highZoneMinutes(recording)
			)
		});
	};

/**
 * Earlier rides of the same workout as this activity. The page passes the candidates riding
 * found; analysis keeps only those recorded before this one, from stored summaries.
 */
export const readEarlierRides =
	(recordings: RecordingRepository) =>
	async (id: ID, candidates: readonly ID[]): Promise<Result<EarlierRide[]>> => {
		try {
			const recording = await recordings.get(id);
			if (!recording) return err('Activity not found.');
			if (!candidates.length) return ok([]);
			return ok(earlierRides(await recordings.summaries(), recording, candidates));
		} catch (error) {
			return err(`Cannot read the earlier rides: ${String(error)}`);
		}
	};
