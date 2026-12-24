// SPDX-License-Identifier: Apache-2.0
import type { ID } from '$lib/shared-kernel/types';
import type { LoadStrategy, SportId } from '$lib/shared-kernel/sports';
import type { MeasuredHighZone } from '../domain/model';
import type { HeatmapLineIndex } from '../domain/terrain/heatmap-lines';
export type { AnalyzeRequest, TrackAnalysis } from '../domain/terrain/analyze';
export type {
	HeatCell,
	HeatmapResolution,
	HeatmapSelection,
	StoredHeatmap
} from '../domain/terrain/heatmap';
/** The heatmap's fix cap; the UI reads it here, not from the domain. */
export { MAX_HEATMAP_POINTS } from '../domain/terrain/heatmap';
/** The heatmap key for every sport's tracks in one map. */
export { ALL_SPORTS } from '../domain/terrain/heatmap-lines';
export type { StoredClimb, StoredSegment, SegmentRide } from '../domain/terrain/rows';
export type { ClimbCategory, SteepestWindow } from '../domain/terrain/stats';
export type { ClimbFilter } from './queries/climbs';
export type { ResolvedThresholds, ThresholdEntry } from '../domain/thresholds';
export type { AnalysisJob, AnalysisStatus } from '../domain/jobs';
export type {
	RecalculationChoice,
	RecalculationOutcome
} from './use-cases/jobs/RecalculateAnalysis';
export { ANALYSIS_VERSION, PERFORMANCE_VERSION } from '../domain/jobs';
export { withTrack as summaryWithTrack } from '../domain/activity-summary';
export type { ActivitySummary, TrackTotalsInput } from '../domain/activity-summary';
export type { ThresholdEditInput } from './use-cases/thresholds/EditThreshold';
export type { ThresholdEntryInput } from './use-cases/thresholds/RecordThresholdEntry';
export type { FtpEstimateOutcome, KnownEffort } from './use-cases/thresholds/EstimateFtp';
export type {
	EstimatedPaceInput,
	EstimatedPaceOutcome
} from './use-cases/thresholds/RecordEstimatedPace';
export type { PaceEstimate } from '../domain/pace-estimate';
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
export type { MorningReadingInput } from './use-cases/monitoring/RecordMorningReadings';
export type { MorningReading } from '../domain/morning';
export type { TrainingZone } from '../domain/zones';
export type { SegmentSummary } from './queries/segments';
export type { ActivityListItemDto } from './queries/activity-calendar';
export type { ClimbBandProfile, GradeBand, ProfileRun } from './queries/track-profile';
export type {
	ClimbAttemptDto,
	ClimbDetailDto,
	ClimbListFilter,
	ClimbNameSource,
	ClimbOverviewDto,
	ClimbSort,
	ClimbSortKey,
	ClimbSummaryDto
} from './queries/climbs';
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

/** One sport's line heatmap index for the tile renderer. */
export type HeatmapLines = Readonly<{
	sport: SportId;
	index: HeatmapLineIndex;
	/** Geographic box of every drawn line, to fit the map; null when nothing is drawn. */
	bounds: Readonly<{ south: number; west: number; north: number; east: number }> | null;
	/** True when the index came from the device-local cache without running the worker. */
	cached: boolean;
}>;
export type { HeatmapLineIndex, LineBand, LineBucket } from '../domain/terrain/heatmap-lines';
/** The small file the heatmap page opens with: a sport's roads by month. */
export type {
	HeatmapOverview,
	StoredHeatmapDetail,
	WorldBox
} from '../domain/terrain/heatmap-overview';
/** Zoomed in this far the map shows street detail, piece by piece. */
export { DETAIL_SCALE, piecesIn } from '../domain/terrain/heatmap-detail';
export type { HeatColours, HeatmapTileRenderer, Rgb } from '../domain/terrain/heatmap-tiles';
/** Drawing those roads as they were at one month, in a worker. */
export type { GrowColours, GrowRenderer } from '../domain/terrain/heatmap-grow';
export { HEAT_SATURATION_PASSES } from '../domain/terrain/heatmap-tiles';
export { HEATMAP_TILE_SIZE } from '../domain/terrain/heatmap-lines';

/** Minimal actual-versus-planned evidence for reviewing one completed session. */
export type RecordingReviewDto = Readonly<{
	sport?: SportId;
	loadMethod?: LoadStrategy;
	id: ID;
	durationMinutes: number | null;
	tss: number | null;
}>;

/** Best uninterrupted mean power for each supported steady-effort duration. */
export type SavedPowerEffortsDto = Readonly<{
	eightMinuteWatts: number | null;
	twentyMinuteWatts: number | null;
}>;

/** Adaptation also needs timing, zone exposure and perceived effort, but not the GPS trace. */
export type CoachingAdaptationRecordingDto = Readonly<{
	sport?: SportId;
	loadMethod?: LoadStrategy;
	id: ID;
	recordedAt: number;
	plannedSessionId: ID | null;
	durationMinutes: number | null;
	tss: number | null;
	zoneMinutesTotal: number | null;
	z1z2Minutes: number | null;
	z4plusMinutes: number | null;
	z5plusMinutes: number | null;
	measuredHighZone?: MeasuredHighZone;
	sessionRpe: number | null;
}>;

/** One daily wellness check-in as Coaching's guardrails read it. */
export type CoachingWellnessCheckInDto = Readonly<{
	at: number;
	/** The athlete's local calendar day of the check-in. */
	day: string;
	/** Hooper 1-7 scale; null when not reported. */
	sleep: number | null;
	fatigue: number | null;
	stress: number | null;
	soreness: number | null;
}>;

/**
 * The evidence Coaching's guardrails ask for over an interval: recordings, wellness and
 * whether the recordings are known to be complete.
 */
export type CoachingAdaptationEvidenceDto = Readonly<{
	recordings: readonly CoachingAdaptationRecordingDto[];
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
	day: string;
	/** rMSSD, ms. */
	hrv: number | null;
	restingHr: number | null;
}>;

/**
 * One sport's dated training-history snapshot for plan generation, grouped by the
 * load method its recordings actually used. Unknown measurements stay null; the
 * consumer checks snapshot freshness against its own clock.
 */
export type CoachingPlanningHistoryDto = Readonly<{
	sport?: SportId;
	loadMethod?: LoadStrategy;
	/** UTC date of the newest dated recording; null is impossible once an entry exists. */
	asOf: string | null;
	/** Analysis's own assessment, not a promise that the history is safe to train on. */
	sufficiency: 'supported' | 'limited' | 'missing';
	/** Set on supported rTSS history: the pace threshold confirms run calibration. */
	calibrated?: boolean;
	ftpWatts: number | null;
	/** Threshold pace in effect at `asOf` in seconds/km; null when none, never from FTP. */
	thresholdPaceSeconds: number | null;
	/** Typed on Athlete, a reviewed Athlete estimate, or typed for a session. */
	thresholdPaceSource: 'entered' | 'estimated' | 'session' | null;
	recentWeeklyMinutes: number | null;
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
	chronicTss: number | null;
}>;
