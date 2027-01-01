// SPDX-License-Identifier: Apache-2.0
/**
 * @file What other parts of the app may know about the analysis: the shapes of its answers.
 */

import type { ID } from '$lib/shared-kernel/types';
import type { LoadStrategy, SportId } from '$lib/shared-kernel/sports';
import type { MeasuredHighZone } from '../domain/model';
export type { AnalyzeRequest, TrackAnalysis } from '../domain/terrain/analyze';
/** The heatmap key for every sport's tracks in one map. */
export { ALL_SPORTS } from '../domain/terrain/heatmap';
export type { StoredClimb } from '../domain/terrain/rows';
export type { ClimbCategory, SteepestWindow } from '../domain/terrain/stats';
export type { ClimbFilter } from './queries/climbs';
export type { ResolvedThresholds, ThresholdEntry } from '../domain/thresholds';
export type { AnalysisJob, AnalysisStatus } from '../domain/jobs';
export type { NamedClimbCatalogStatus } from '../domain/ports';
export type {
	RecalculationChoice,
	RecalculationOutcome
} from './use-cases/jobs/RecalculateAnalysis';
export { ANALYSIS_VERSION, PERFORMANCE_VERSION, jobId } from '../domain/jobs';
export { withTrack as summaryWithTrack } from '../domain/activity-summary';
export type { ActivitySummary, TrackTotalsInput } from '../domain/activity-summary';
export type { ThresholdEditInput } from './use-cases/thresholds/EditThreshold';
export type { ThresholdEntryInput } from './use-cases/thresholds/RecordThresholdEntry';
export type { PastWeight } from './use-cases/thresholds/RecordPastWeights';
export type { FtpEstimateOutcome, KnownEffort } from './use-cases/thresholds/EstimateFtp';
export type {
	EstimatedPaceInput,
	EstimatedPaceOutcome
} from './use-cases/thresholds/RecordEstimatedPace';
export type { PaceEstimate } from '../domain/pace-estimate';
export type { CssEstimate, SwimEffortCurve } from '../domain/css-estimate';
export type { PaceEstimates, HrEstimates } from './queries/thresholds';
export type {
	EstimatedHrInput,
	EstimatedHrOutcome
} from './use-cases/thresholds/RecordEstimatedHr';
export type { HrEstimate } from '../domain/hr-estimate';
export type { SportZones, ZoneSet } from './queries/zones';
export type { ThresholdOverview, ThresholdPreview } from './queries/threshold-overview';
export type { ThresholdFact, ThresholdSuggestion } from '../domain/threshold-review';
export type { AerobicSignals, HrOffset } from './queries/aerobic-signals';
export type { TypedSwimInput } from './use-cases/AddTypedSwim';
export type { MorningReadingInput } from './use-cases/monitoring/RecordMorningReadings';
export type { MorningReading } from '../domain/morning';
export type { TrainingZone } from '../domain/zones';
export type { DoubleActivity } from './queries/doubles';
export type { ActivityListItemDto } from './queries/activity-calendar';
export type { ClimbBandProfile, GradeBand, ProfileRun } from './queries/track-profile';
export type {
	ClimbAttemptDto,
	ClimbDetailDto,
	ClimbListFilter,
	ClimbNameSource,
	ClimbSort,
	ClimbSortKey,
	ClimbSummaryDto
} from './queries/climbs';
export { plainWords } from '../domain/terrain/atlas';
export type {
	AtlasArea,
	AtlasClimb,
	ClimbRoad,
	AtlasGround,
	ClimbAtlas,
	ClimbTime
} from './queries/climb-atlas';
/** Longest name the athlete may give a climb; the form uses it as its limit. */
export { ATHLETE_CLIMB_NAME_MAX } from '../domain/terrain/athleteClimbs';
export type {
	NamedClimbAttemptDto,
	NamedClimbDetailDto,
	NamedClimbSummaryDto
} from './queries/named-climbs';
export type {
	Observation,
	PerformanceInput,
	Performance,
	AnalysisMarker,
	Recording,
	RecordingCoverage,
	Thresholds,
	WellnessCheckIn
} from '../domain/model';

/** The small file the heatmap page opens with: a sport's roads by month. */
export type {
	HeatmapOverview,
	StoredHeatmapDetail,
	WorldBox
} from '../domain/terrain/heatmap-overview';
/** Zoomed in this far the map shows street detail, piece by piece. */
export { DETAIL_SCALE, piecesIn } from '../domain/terrain/heatmap-detail';
/** Drawing those roads as they were at one month, in a worker. */
export type { GrowColours, GrowRenderer } from '../domain/terrain/heatmap-grow';
/** The spot on the map a tap asks about, and the activities found there. */
export { spotAt, type RoadSpot } from '../domain/terrain/roads-nearby';
export type { ActivityOnRoad } from './use-cases/terrain/FindActivitiesOnRoad';

/** Minimal actual-versus-planned evidence for reviewing one completed session. */
export type RecordingReviewDto = Readonly<{
	/** The sport. */
	sport?: SportId;
	/** How the load was measured. */
	loadMethod?: LoadStrategy;
	/** The unique name of the activity. */
	id: ID;
	/** How long, in minutes; null when unknown. */
	durationMinutes: number | null;
	/** The training load; null when unknown. */
	tss: number | null;
}>;

/** Best uninterrupted mean power for each supported steady-effort duration. */
export type SavedPowerEffortsDto = Readonly<{
	/** The best average power over 8 minutes, in watts; null when unknown. */
	eightMinuteWatts: number | null;
	/** The best average power over 20 minutes, in watts; null when unknown. */
	twentyMinuteWatts: number | null;
}>;

/** Adaptation also needs timing, zone exposure and perceived effort, but not the GPS trace. */
export type CoachingAdaptationRecordingDto = Readonly<{
	/** The sport. */
	sport?: SportId;
	/** How the load was measured. */
	loadMethod?: LoadStrategy;
	/** The unique name of the activity. */
	id: ID;
	/** When it was, in Unix milliseconds. */
	recordedAt: number;
	/** The planned session it belongs to; null without one. */
	plannedSessionId: ID | null;
	/** How long, in minutes; null when unknown. */
	durationMinutes: number | null;
	/** The training load; null when unknown. */
	tss: number | null;
	/** Minutes in all zones together; null when unknown. */
	zoneMinutesTotal: number | null;
	/** Easy minutes, in zones 1 and 2; null when unknown. */
	z1z2Minutes: number | null;
	/** Hard minutes, in zone 4 and higher; null when unknown. */
	z4plusMinutes: number | null;
	/** Very hard minutes, in zone 5 and higher; null when unknown. */
	z5plusMinutes: number | null;
	/** Measured time above the threshold. */
	measuredHighZone?: MeasuredHighZone;
	/** How hard it felt, from 0 to 10; null when not given. */
	sessionRpe: number | null;
}>;

/** One daily wellness check-in as Coaching's guardrails read it. */
export type CoachingWellnessCheckInDto = Readonly<{
	/** When, in Unix milliseconds. */
	at: number;
	/** The athlete's local calendar day of the check-in. */
	day: string;
	/** Hooper 1-7 scale; null when not reported. */
	sleep: number | null;
	/** How tired the athlete is, from 1 to 7; null when not given. */
	fatigue: number | null;
	/** How much stress they have, from 1 to 7; null when not given. */
	stress: number | null;
	/** How sore their muscles are, from 1 to 7; null when not given. */
	soreness: number | null;
}>;

/**
 * The evidence Coaching's guardrails ask for over an interval: recordings, wellness and
 * whether the recordings are known to be complete.
 */
export type CoachingAdaptationEvidenceDto = Readonly<{
	/** The recorded activities. */
	recordings: readonly CoachingAdaptationRecordingDto[];
	/** The check-ins. */
	wellness: readonly CoachingWellnessCheckInDto[];
	/** True only when the query can account for every recording in the requested interval. */
	recordingsComplete: boolean;
	/** Declared coverage start inside the interval; later windows are complete. */
	recordingsCompleteFrom?: number | null;
	/** True only when the query can account for every wellness check-in in the requested interval. */
	wellnessComplete: boolean;
	/** The athlete's local calendar day of the interval's end. */
	localDay: string;
	/** Morning readings for the 60 local days ending at `morningDay`, oldest first. */
	morning?: readonly CoachingMorningDto[];
	/** The local day of the interval's end. */
	morningDay?: string;
}>;

/** One morning's overnight values; null when the device did not measure them. */
export type CoachingMorningDto = Readonly<{
	/** The day. */
	day: string;
	/** rMSSD, ms. */
	hrv: number | null;
	/** Heartbeats per minute at rest; null when not measured. */
	restingHr: number | null;
}>;

/**
 * One sport's dated training-history snapshot for plan generation, grouped by the
 * load method its recordings actually used. Unknown measurements stay null; the
 * consumer checks snapshot freshness against its own clock.
 */
export type CoachingPlanningHistoryDto = Readonly<{
	/** The sport. */
	sport?: SportId;
	/** How the load was measured. */
	loadMethod?: LoadStrategy;
	/** UTC date of the newest dated recording; null is impossible once an entry exists. */
	asOf: string | null;
	/** Analysis's own assessment, not a promise that the history is safe to train on. */
	sufficiency: 'supported' | 'limited' | 'missing';
	/** Set on supported rTSS history: the pace threshold confirms run calibration. */
	calibrated?: boolean;
	/** The power the athlete can hold for about an hour, in watts; null when unknown. */
	ftpWatts: number | null;
	/** Threshold pace in effect at `asOf` in seconds/km; null when none, never from FTP. */
	thresholdPaceSeconds: number | null;
	/** Typed on Athlete, a reviewed Athlete estimate, or typed for a session. */
	thresholdPaceSource: 'entered' | 'estimated' | 'session' | null;
	/** Minutes a week lately; null when unknown. */
	recentWeeklyMinutes: number | null;
	/** Training load a week lately; null when unknown. */
	recentWeeklyTss: number | null;
	/** Longest dated session in the 30 days ending at `asOf`; null when none has a duration. */
	longestSessionMinutes: number | null;
	/**
	 * Acute (7-day) and chronic (42-day) exponentially weighted load for this sport and
	 * method, ending at `asOf` — the performance-management chart's fatigue and fitness.
	 * Null when the method has no scored recordings; days without activity count as zero
	 * load, and unscored recordings are left out rather than zero-filled.
	 */
	acuteTss: number | null;
	/** The slow average of the load: fitness. */
	chronicTss: number | null;
}>;
