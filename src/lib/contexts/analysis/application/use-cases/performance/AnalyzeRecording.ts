// SPDX-License-Identifier: Apache-2.0
/**
 * @file Works out the numbers of one activity, such as load, zones and best efforts, and saves them.
 */

import { err, ok, type ClockPort, type ID, type Result } from '$lib/shared-kernel/types';
import type { HeartRange } from '$lib/shared-kernel/load-math';
import { getSport, sportId, SPORTS, type SportRegistry } from '$lib/shared-kernel/sports';
import type {
	AnalysisMarker,
	Performance,
	PerformanceInput,
	Recording,
	RecordingAnalysis,
	Thresholds
} from '../../../domain/model';
import type {
	RecordingAnalysisWriter,
	RecordingRepository,
	RecordingSamplesReader,
	ThresholdHistoryRepository
} from '../../../domain/ports';
import { PERFORMANCE_VERSION, finishedPerformanceJob } from '../../../domain/jobs';
import { swimDistanceStress } from '../../../domain/performance/load';
import { resolveThresholds } from '../../../domain/thresholds';
import { withTrack, type TrackTotalsInput } from '../../../domain/activity-summary';

/**
 * Measured totals of the GPS track a recording links to; null when that track is gone.
 * Read through the outdoor track totals query, by ID only.
 */
export type TrackTotalsReader = (trackId: ID) => Promise<Result<TrackTotalsInput | null>>;

/**
 * Road grade at the times of the linked track's fixes, null where the altitude cannot tell;
 * an empty map when the track is gone. Read through the outdoor query, by ID only.
 */
export type TrackGradesReader = (
	trackId: ID
) => Promise<Result<ReadonlyMap<number, number | null>>>;

/** Runs the pure performance analysis off the main thread. */
export type PerformanceCompute = (input: PerformanceInput) => Promise<Result<Performance>>;

/**
 * Analysis stored a new result, only marked a recording without samples as analyzed
 * (its stored summary is unchanged), or found the recording gone.
 */
export type AnalyzeOutcome = 'analyzed' | 'unchanged' | 'missing';

/** Thresholds typed for the session win; only a session without any uses the history. */
function hasSessionThresholds(recording: Recording) {
	return Object.values(recording.thresholds ?? {}).some((value) => value !== undefined);
}

/** The recording fields that mirror one performance result; unknown zones stay null. */
export function recordingFields(result: Performance): Omit<RecordingAnalysis, 'analysis'> {
	// The summary is stored beside the performance, where lists read it, not inside it.
	const { summary, ...performance } = result;
	const zones = performance.zoneMinutes;
	return {
		performance,
		summary: summary ?? null,
		tss: performance.tss,
		loadMethod: performance.loadMethod,
		zoneMinutesTotal: zones?.total ?? null,
		z1z2Minutes: zones?.z1z2 ?? null,
		z4plusMinutes: zones?.z4plus ?? null,
		z5plusMinutes: zones?.z5plus ?? null
	};
}

/** The load of a typed swim from its distance and time; null without a threshold pace. */
export function typedLoad(
	recording: Recording,
	{ paceSeconds }: Thresholds
): Pick<RecordingAnalysis, 'tss' | 'loadMethod'> {
	const { distanceM = null, durationSeconds = null } = recording.swim ?? {};
	const tss =
		paceSeconds && distanceM !== null && durationSeconds !== null
			? swimDistanceStress(distanceM, durationSeconds, 1000 / paceSeconds)
			: null;
	return { tss, loadMethod: tss === null ? 'none' : 'sTSS' };
}

/**
 * Analyze one stored recording and store the result with its finished job. Session
 * thresholds typed in the cockpit are kept; otherwise each threshold comes from the
 * Settings history in effect on the recording's date, and none when there is none.
 * A recording without samples keeps its stored summary: nothing is recomputed to null. A typed
 * swim keeps what the athlete typed; only its load follows the threshold.
 * Distance, moving time and ascent come from the linked GPS track when it covered any.
 */
export function AnalyzeRecording(deps: {
	/** Where the activities are kept. */
	recordings: RecordingRepository;
	/** Where the second-by-second measurements are kept. */
	samples: RecordingSamplesReader;
	/** Where the thresholds are kept. */
	thresholds: ThresholdHistoryRepository;
	/** Saves the results. */
	writer: RecordingAnalysisWriter;
	/** Does the calculations. */
	compute: PerformanceCompute;
	/** The current time. */
	clock: ClockPort;
	/** Without it, distance and ascent come from the samples alone. */
	trackTotals?: TrackTotalsReader;
	/** Without it, imported runs have no grade and score by heart rate. */
	trackGrades?: TrackGradesReader;
	/** Resting and maximum heart rate; without them heart rate scores against its threshold alone. */
	heartRange?: () => Promise<Result<HeartRange | null>>;
	/** The known sports. */
	registry?: SportRegistry;
}) {
	return async (id: ID): Promise<Result<AnalyzeOutcome>> => {
		let recording: Recording | undefined;
		try {
			recording = await deps.recordings.get(id);
		} catch (error) {
			return err(`Cannot read the recording: ${String(error)}`);
		}
		if (!recording) return ok('missing');
		const sport = sportId(recording.sport);
		const recordedAt = recording.recordedAt ?? null;
		let thresholds: Thresholds = {};
		let source: AnalysisMarker['thresholdSource'] = 'none';
		let entryIds: readonly ID[] = [];
		if (hasSessionThresholds(recording)) {
			thresholds = recording.thresholds!;
			source = 'session';
		} else if (recordedAt !== null) {
			let history;
			try {
				history = await deps.thresholds.list();
			} catch (error) {
				return err(`Cannot read your threshold history: ${String(error)}`);
			}
			const resolved = resolveThresholds(history, sport, recordedAt);
			if (resolved.sources.length) {
				thresholds = resolved.thresholds;
				source = 'history';
				entryIds = resolved.sources;
			}
		}
		const stored = await deps.samples.get(id);
		if (!stored.ok) return stored;
		let samples = stored.value ?? [];
		// Imported files carry no grade, and hill-adjusted running load needs one.
		const descriptor = getSport(sport, deps.registry);
		if (
			recording.trackId &&
			deps.trackGrades &&
			descriptor.ok &&
			descriptor.value.unit === 'pace' &&
			sport === 'run' &&
			samples.some((sample) => sample.speedMps !== null) &&
			samples.every((sample) => sample.grade === null)
		) {
			const grades = await deps.trackGrades(recording.trackId);
			if (!grades.ok) return grades;
			if (grades.value.size)
				samples = samples.map((sample) => ({
					...sample,
					grade: grades.value.get(sample.at) ?? null
				}));
		}
		const range = deps.heartRange ? await deps.heartRange() : ok(null);
		if (!range.ok) return range;
		const known = range.value ? { heartRange: range.value } : {};
		let fields: Omit<RecordingAnalysis, 'analysis'> = {};
		if (samples.length) {
			let result: Result<Performance>;
			try {
				result = await deps.compute({
					sport,
					registry: deps.registry ?? SPORTS,
					samples,
					thresholds,
					...(recording.swim && { swim: recording.swim }),
					...known
				});
			} catch (error) {
				return err(`The performance worker failed: ${String(error)}`);
			}
			if (!result.ok) return result;
			fields = recordingFields(result.value);
		} else if (recording.typed) fields = typedLoad(recording, thresholds);
		if (recording.trackId && deps.trackTotals && sport !== 'swim') {
			const totals = await deps.trackTotals(recording.trackId);
			if (!totals.ok) return totals;
			const summary = withTrack(fields.summary ?? null, totals.value);
			const level = descriptor.ok && descriptor.value.level;
			if (summary)
				fields = { ...fields, summary: level ? { ...summary, elevationGainM: null } : summary };
		}
		const now = deps.clock.now();
		const job = finishedPerformanceJob(id, { sport, recordedAt, thresholdSource: source }, now);
		const analysis: AnalysisMarker = {
			version: PERFORMANCE_VERSION,
			analyzedAt: now,
			thresholdSource: source,
			thresholdEntryIds: entryIds,
			...known
		};
		const saved = await deps.writer.save(id, { ...fields, analysis }, job);
		if (!saved.ok) return saved;
		if (!saved.value) return ok('missing');
		return ok(samples.length || recording.typed ? 'analyzed' : 'unchanged');
	};
}
