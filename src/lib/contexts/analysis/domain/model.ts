// SPDX-License-Identifier: Apache-2.0
import type { ID } from '$lib/shared-kernel/types';
import type { HeartRange } from '$lib/shared-kernel/load-math';
import type { LoadStrategy, SportId, SportRegistry } from '$lib/shared-kernel/sports';
import type { ActivityKind } from '$lib/shared-kernel/activity-kind';
import type { ActivitySummary } from './activity-summary';

/** One measured second. Pauses and missing seconds break contiguous windows. */
export type Observation = Readonly<{
	/** Session-aligned milliseconds. Adjacency in the array does not imply adjacent seconds. */
	at: number;
	power: number | null;
	speedMps: number | null;
	/** Vertical rise divided by horizontal distance; null means unknown, zero means level. */
	grade: number | null;
	hr: number | null;
	cadence: number | null;
}>;
/** Explicit activity calibration in watts, seconds/km and bpm. Absence disables that method. */
export type Thresholds = { ftp?: number; paceSeconds?: number; hr?: number };
/** What a performance analysis needs: the sport, the samples and the athlete's thresholds. */
export type PerformanceInput = {
	sport: SportId;
	registry?: SportRegistry;
	samples: readonly Observation[];
	thresholds: Thresholds;
	/** Resting and maximum heart rate, when both are known. */
	heartRange?: HeartRange;
};
/** Best mean output for a duration, expressed as watts or seconds/km for display. */
export type Effort = { seconds: number; value: number };
/** One steady stretch: its mean power and the mean heart rate after the lag. */
export type HrPowerPoint = { watts: number; hr: number };
/** One steady stretch: its mean hill-adjusted speed in m/s and the mean heart rate after the lag. */
export type HrSpeedPoint = { mps: number; hr: number };
/** Optional fields let consumers distinguish an unsupported metric from an inconclusive one. */
export type Performance = {
	powerCurve?: Effort[];
	paceCurve?: Effort[];
	/** Best mean heart rate in bpm for 10, 20, 30 and 60 minutes, plausible readings only. */
	hrCurve?: Effort[];
	/** Best 30-second mean heart rate in bpm, for the athlete's maximum. */
	peakHr?: number;
	/** Steady 5-minute stretches with power and heart rate, for estimating heart rate at FTP. */
	hrPower?: HrPowerPoint[];
	/** Steady 5-minute stretches of hill-adjusted speed and heart rate, for pace sports. */
	hrSpeed?: HrSpeedPoint[];
	bestEfforts?: Effort[];
	distanceEfforts?: { metres: number; seconds: number }[];
	decoupling?: number | null;
	eddington?: number | null;
	tss: number | null;
	loadMethod: LoadStrategy;
	loadReason?: string;
	measuredHighZone?: MeasuredHighZone;
	zoneMinutes?: ZoneMinutes;
	/** Sample totals and averages; distance and ascent may later come from the track. */
	summary?: ActivitySummary;
};

/**
 * Measured cycling power minutes by FTP band: Z1-Z2 up to 75%, Z4+ above 90% and
 * Z5+ above 105%. The total counts only seconds with power, so Z3 stays in the denominator.
 */
export type ZoneMinutes = Readonly<{ total: number; z1z2: number; z4plus: number; z5plus: number }>;

/** Observed cycling seconds above 105% FTP and the inclusive bounds of those observations. */
export type MeasuredHighZone = Readonly<{ seconds: number; firstAt: number; lastAt: number }>;

/** How a stored recording's analysis was produced, for audit and reruns. */
export type AnalysisMarker = Readonly<{
	version: number;
	analyzedAt: number;
	/** Session thresholds typed in the cockpit, dated Settings history, or none at all. */
	thresholdSource: 'session' | 'history' | 'none';
	/** Settings history entries that supplied a value; empty unless the source is history. */
	thresholdEntryIds: readonly ID[];
	/** Resting and maximum heart rate offered to the score; absent when unknown. */
	heartRange?: HeartRange;
}>;

/**
 * Persisted activity keyed by the recording ID, not the Riding session ID. A historical
 * summary can support coaching review even when no raw samples or curve data survive.
 */
export type Recording = Readonly<{
	id: ID;
	/** The title the source gave the activity (an import or a followed workout); absent if none. */
	name?: string;
	/** Mountain bike, gravel, indoor and the like, as its source recorded it; absent if not. */
	kind?: ActivityKind;
	simulated?: boolean;
	sport?: SportId;
	loadMethod?: LoadStrategy;
	performance?: Performance;
	/**
	 * Written with a new recording; storage keeps them apart, so reads of a recording
	 * never include them. Analysis reads them through RecordingSamplesReader.
	 */
	samples?: readonly Observation[];
	thresholds?: Thresholds;
	trackId?: ID;
	recordedAt?: number | null;
	plannedSessionId?: ID | null;
	durationMinutes?: number | null;
	tss?: number | null;
	zoneMinutesTotal?: number | null;
	z1z2Minutes?: number | null;
	z4plusMinutes?: number | null;
	z5plusMinutes?: number | null;
	sessionRpe?: number | null;
	/** Measured totals for lists; absent until analysis has run, null when nothing measured. */
	summary?: ActivitySummary | null;
	/** Absent until the background analysis has run on this recording. */
	analysis?: AnalysisMarker;
}>;

/** The fields one analysis run replaces on a stored recording; other fields stay. */
export type RecordingAnalysis = Readonly<
	Pick<
		Recording,
		| 'performance'
		| 'tss'
		| 'loadMethod'
		| 'zoneMinutesTotal'
		| 'z1z2Minutes'
		| 'z4plusMinutes'
		| 'z5plusMinutes'
		| 'summary'
	> & { analysis: AnalysisMarker }
>;

/**
 * Athlete-reported Hooper items for one UTC date, each 1 (very, very good) to
 * 7 (very, very bad). Null means not reported; the latest save for a date replaces it.
 */
export type WellnessCheckIn = Readonly<{
	/** UTC date `YYYY-MM-DD`; one check-in per day. */
	id: string;
	at: number;
	sleep: number | null;
	fatigue: number | null;
	stress: number | null;
	soreness: number | null;
}>;

/** The fixed ID of the single recording coverage statement. */
export const recordingCoverageId = 'recording-coverage';
/**
 * The athlete's statement that every training session on or after `since` (UTC midnight)
 * is recorded in this app. Only this statement lets absence of a recording mean no training.
 */
export type RecordingCoverage = Readonly<{
	id: typeof recordingCoverageId;
	since: number;
	declaredAt: number;
}>;
