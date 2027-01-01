// SPDX-License-Identifier: Apache-2.0
/**
 * @file What an activity is made of, second by second and in total, and what the athlete tells about
 * themselves.
 */

import type { ID } from '$lib/shared-kernel/types';
import type { HeartRange } from '$lib/shared-kernel/load-math';
import type { LoadStrategy, SportId, SportRegistry } from '$lib/shared-kernel/sports';
import type { ActivityKind } from '$lib/shared-kernel/activity-kind';
import type { SwimDetails } from '$lib/shared-kernel/swim';
import type { ActivitySummary } from './activity-summary';

/** One measured second. Pauses and missing seconds break contiguous windows. */
export type Observation = Readonly<{
	/** Session-aligned milliseconds. Adjacency in the array does not imply adjacent seconds. */
	at: number;
	/** Watts; null when not measured. */
	power: number | null;
	/** Metres per second; null when not measured. */
	speedMps: number | null;
	/** Vertical rise divided by horizontal distance; null means unknown, zero means level. */
	grade: number | null;
	/** Heartbeats per minute; null when not measured. */
	hr: number | null;
	/** Turns of the pedals, or steps, per minute; null when not measured. */
	cadence: number | null;
}>;
/** Explicit activity calibration in watts, seconds/km and bpm. Absence disables that method. */
export type Thresholds = { ftp?: number; paceSeconds?: number; hr?: number };
/** What a performance analysis needs: the sport, the samples and the athlete's thresholds. */
export type PerformanceInput = {
	/** The sport. */
	sport: SportId;
	/** The known sports. */
	registry?: SportRegistry;
	/** The measurements, second by second. */
	samples: readonly Observation[];
	/** The athlete's thresholds. */
	thresholds: Thresholds;
	/** Resting and maximum heart rate, when both are known. */
	heartRange?: HeartRange;
	/** Swims only: the pool and its lengths. */
	swim?: SwimDetails;
};
/** Best mean output for a duration, expressed as watts or seconds/km for display. */
export type Effort = { seconds: number; value: number };
/** One steady stretch: its mean power and the mean heart rate after the lag. */
export type HrPowerPoint = { watts: number; hr: number };
/** One steady stretch: its mean hill-adjusted speed in m/s and the mean heart rate after the lag. */
export type HrSpeedPoint = { mps: number; hr: number };
/** Optional fields let consumers distinguish an unsupported metric from an inconclusive one. */
export type Performance = {
	/** The best average power for each duration. */
	powerCurve?: Effort[];
	/** The best average pace for each duration. */
	paceCurve?: Effort[];
	/** Best mean heart rate in bpm for 10, 20, 30 and 60 minutes, plausible readings only. */
	hrCurve?: Effort[];
	/** Best 30-second mean heart rate in bpm, for the athlete's maximum. */
	peakHr?: number;
	/** Steady 5-minute stretches with power and heart rate, for estimating heart rate at FTP. */
	hrPower?: HrPowerPoint[];
	/** Steady 5-minute stretches of hill-adjusted speed and heart rate, for pace sports. */
	hrSpeed?: HrSpeedPoint[];
	/** The best efforts. */
	bestEfforts?: Effort[];
	/** The fastest time over fixed distances. */
	distanceEfforts?: { metres: number; seconds: number }[];
	/** How much the effort per heartbeat dropped, in percent; null when unknown. */
	decoupling?: number | null;
	/**
	 * The Eddington number of this activity: 150 means 150 whole minutes at 150 watts or more.
	 * Runs count km/h instead of watts. Null when unknown.
	 */
	eddington?: number | null;
	/** The training load; null when unknown. */
	tss: number | null;
	/** How the load was measured. */
	loadMethod: LoadStrategy;
	/** Why there is no load. */
	loadReason?: string;
	/** Measured time above the threshold. */
	measuredHighZone?: MeasuredHighZone;
	/** Minutes in each group of zones. */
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
	/** The version of the calculations. */
	version: number;
	/** When it was worked out, in Unix milliseconds. */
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
	/** The unique name of the activity. */
	id: ID;
	/** The title the source gave the activity (an import or a followed workout); absent if none. */
	name?: string;
	/** Mountain bike, gravel, indoor and the like, as its source recorded it; absent if not. */
	kind?: ActivityKind;
	/** Whether it came from the simulator. */
	simulated?: boolean;
	/** Whether the athlete typed this summary by hand; typed activities are never uploaded. */
	typed?: true;
	/** The sport. */
	sport?: SportId;
	/** Swims only: the pool, its lengths and the totals the watch or the athlete gave. */
	swim?: SwimDetails;
	/** How the load was measured. */
	loadMethod?: LoadStrategy;
	/** Everything that was worked out from the measurements. */
	performance?: Performance;
	/**
	 * Written with a new recording; storage keeps them apart, so reads of a recording
	 * never include them. Analysis reads them through RecordingSamplesReader.
	 */
	samples?: readonly Observation[];
	/** Thresholds the athlete typed for this session. */
	thresholds?: Thresholds;
	/** The GPS track that belongs to it. */
	trackId?: ID;
	/** When it was, in Unix milliseconds; null when unknown. */
	recordedAt?: number | null;
	/** The planned session it belongs to; null without one. */
	plannedSessionId?: ID | null;
	planId?: ID | null;
	/** How long, in minutes; null when unknown. */
	durationMinutes?: number | null;
	/** The training load; null when unknown. */
	tss?: number | null;
	/** Minutes in all zones together; null when unknown. */
	zoneMinutesTotal?: number | null;
	/** Easy minutes, in zones 1 and 2; null when unknown. */
	z1z2Minutes?: number | null;
	/** Hard minutes, in zone 4 and higher; null when unknown. */
	z4plusMinutes?: number | null;
	/** Very hard minutes, in zone 5 and higher; null when unknown. */
	z5plusMinutes?: number | null;
	/** How hard it felt, from 0 to 10; null when not given. */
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
	/** When it was filled in, in Unix milliseconds. */
	at: number;
	/** How badly the athlete slept. */
	sleep: number | null;
	/** How tired they are. */
	fatigue: number | null;
	/** How much stress they have. */
	stress: number | null;
	/** How sore their muscles are. */
	soreness: number | null;
}>;

/** The fixed ID of the single recording coverage statement. */
export const recordingCoverageId = 'recording-coverage';
/**
 * The athlete's statement that every training session on or after `since` (UTC midnight)
 * is recorded in this app. Only this statement lets absence of a recording mean no training.
 */
export type RecordingCoverage = Readonly<{
	/** There is only one statement, so its name never changes. */
	id: typeof recordingCoverageId;
	/** From which day on, in Unix milliseconds. */
	since: number;
	/** When the athlete said it, in Unix milliseconds. */
	declaredAt: number;
}>;
