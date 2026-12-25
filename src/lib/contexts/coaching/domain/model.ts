// SPDX-License-Identifier: Apache-2.0
import type { ID } from '$lib/shared-kernel/types';
import type { LoadStrategy, SportId } from '$lib/shared-kernel/sports';
import type {
	CapacityVector,
	GoalAssessment,
	GoalAvailableDay,
	GoalRequirements,
	GuardrailWarning,
	PlanningMode
} from './goal-model';

/** The training phases a plan moves through towards its goal. */
export type Phase = 'base' | 'build' | 'peak' | 'taper' | 'recovery';
/** Selects a sequence of training purposes, not a prescribed distribution of time in zones. */
export type Periodization = 'linear' | 'block' | 'reverse-linear' | 'polarized' | 'pyramidal';
/** The weekly training volume level a plan is generated for. */
export type VolumeTier = 'low' | 'medium' | 'high';
/** Stable policy identifier plus the explanation captured when the decision was made. */
export type AppliedRule = Readonly<{ id: string; explanation: string }>;
/** The UTC calendar date ends the planning horizon; the event itself is not a workout slot. */
export type GoalEvent = Readonly<{ id: ID; name: string; date: string; priority: 'A' | 'B' | 'C' }>;
/** One sport per weekday (Sunday = 0); minutes are an upper bound, not a booking. */
export type Availability = Readonly<{ weekday: number; minutes: number; sport?: SportId }>;
/** Legacy untagged data means cycling with powerTSS. Other sports need an explicit method. */
export type LoadSource = Readonly<{ sport?: SportId; loadMethod?: LoadStrategy }>;
/** Explicit percentages of total measured zone time, leaving room for Z3. */
export type PolarizationTargets = Readonly<{
	z1z2Percent: number;
	z4plusPercent: number;
}>;

/** One sport's dated history. The provider assesses sufficiency; the coach also checks freshness. */
export type PlanningEvidence = LoadSource &
	Readonly<{
		/** Explicit confirmation of a sport-specific threshold for a non-power estimate. */
		calibrated?: boolean;
		asOf: string | null;
		sufficiency: 'supported' | 'limited' | 'missing';
		ftpWatts: number | null;
		/** Pace sports: threshold pace (s/km) in effect at `asOf`, and where it came from. */
		thresholdPaceSeconds?: number | null;
		thresholdPaceSource?: 'entered' | 'estimated' | 'session' | null;
		recentWeeklyMinutes: number | null;
		recentWeeklyTss: number | null;
		longestSessionMinutes: number | null;
		/**
		 * Acute (7-day) and chronic (42-day) weighted load for this sport and method,
		 * ending at `asOf` — the PMC fatigue/fitness pair the taper individualization
		 * reads. Optional: plans saved before these existed carry neither.
		 */
		acuteTss?: number | null;
		chronicTss?: number | null;
	}>;

/** Main physiological target of a calibrated catalog workout; Coaching's own vocabulary. */
export type TrainingEmphasis =
	'recovery' | 'endurance' | 'tempo' | 'sweetspot' | 'threshold' | 'vo2' | 'anaerobic' | 'test';

/** Prescription metadata supplied through a port, not a copy of a foreign workout. */
export type WorkoutReference = LoadSource &
	Readonly<{
		id: ID;
		minutes: number;
		intensity: 'easy' | 'hard';
		estimatedTss: number | null;
		/** Null or absent for workouts without calibration; selection then ignores emphasis. */
		emphasis?: TrainingEmphasis | null;
	}>;

/** One primary history plus optional histories for distinct sports, keyed by sport rather than slot. */
export type GeneratePlanInput = Readonly<{
	id: ID;
	goal: GoalEvent;
	startDate: string;
	availability: readonly Availability[];
	/** Optional lower weekly ceiling; without it the days' total is the ceiling. */
	weeklyMinutes?: number;
	/** Legacy self-rated volume band; new plans leave it out and are capped by their days. */
	volumeTier?: VolumeTier;
	periodization: Periodization;
	/** The plan this one replaces after a goal or day change; the old plan stays saved. */
	replaces?: ID;
	evidence: PlanningEvidence;
	sportEvidence?: readonly PlanningEvidence[];
	polarizationTargets?: PolarizationTargets | null;
	/** Why the athlete or the advisor asked for this plan; recorded in the audit explanation. */
	reason?: string;
	/** AI-authored plans record who asked; absent on the athlete's own form. */
	source?: AuditSource;
}>;

/**
 * A dated prescription, not an observation. Adaptation can change the referenced
 * workout or status while retaining the session ID used to link recordings.
 */
export type PlannedSession = LoadSource &
	Readonly<{
		id: ID;
		date: string;
		status: 'planned' | 'completed' | 'missed' | 'withheld';
		phase: Phase;
		workoutId: ID;
		minutes: number;
		intensity: 'easy' | 'hard';
		estimatedTss: number | null;
		appliedRules: readonly AppliedRule[];
		/**
		 * The recording that closed a completed session: linked by the cockpit, or paired by
		 * the coach on the same day and sport. Absent on sessions completed before this existed.
		 */
		completedBy?: Readonly<{ recordingId: ID; match: 'linked' | 'same-day' }>;
		/**
		 * `coverage`: the coach marked this session missed because no activity arrived under the
		 * athlete's recording-coverage statement. A later activity still completes it. Absent on
		 * misses the athlete confirmed, which stay missed.
		 */
		missedBy?: 'coverage';
		/**
		 * The day the coach planned this session on, when the athlete moved it. That day stays
		 * empty when the plan is recalculated. Absent on its own day.
		 */
		movedFrom?: string;
	}>;

/** Compare a budget with the sum of fitted workouts only within one sport and load method. */
export type SportLoad = Readonly<{
	sport: SportId;
	loadMethod: LoadStrategy;
	targetTss: number | null;
	scheduledTss: number | null;
}>;

/**
 * Inclusive microcycle of at most seven days. Minutes span sports; scalar TSS
 * is null for mixed plans. Older single-sport weeks may lack the breakdown.
 */
export type PlanWeek = Readonly<{
	id: ID;
	startDate: string;
	endDate: string;
	phase: Phase;
	targetMinutes: number;
	scheduledMinutes: number;
	targetTss: number | null;
	scheduledTss: number | null;
	sportLoads?: readonly SportLoad[];
	rampRate: number;
	sessions: readonly PlannedSession[];
	appliedRules: readonly AppliedRule[];
}>;

/** Generated schedule and its original inputs. Revision changes do not reset generation time. */
export type Plan = Readonly<{
	id: ID;
	goal: GoalEvent;
	startDate: string;
	generatedAt: number;
	revision: number;
	/** Starting phase, not a live indication of the rider's current phase. */
	phase: Phase;
	periodization: Periodization;
	/** Legacy self-rated volume band; absent on plans capped only by their days. */
	volumeTier?: VolumeTier;
	/** Requested weekly ceiling; absent when the days' total is the ceiling, and on plans
	 * generated before replanning existed (those have a volume tier). */
	weeklyMinutes?: number;
	/** The plan this one replaced; absent on a first plan. */
	replaces?: ID;
	availability: readonly Availability[];
	polarizationTargets: PolarizationTargets | null;
	evidence: PlanningEvidence;
	sportEvidence?: readonly PlanningEvidence[];
	confidence: 'low' | 'medium';
	weeks: readonly PlanWeek[];
	workoutIds: readonly ID[];
	appliedRules: readonly AppliedRule[];
	/** Same-day pairs the athlete undid; the coach never pairs them again. */
	rejectedMatches?: readonly Readonly<{ plannedSessionId: ID; recordingId: ID }>[];
	/** Goal-based coaching (opt-in beside legacy); absent means a legacy plan. */
	planningMode?: PlanningMode;
	/** Goal-based plans schedule on the athlete's local days; legacy plans use UTC days. */
	dateFrame?: 'local' | 'utc';
	/** IANA timezone of a goal-based plan's local day frame. */
	timeZone?: string;
	/** The structured goal a goal-based plan was generated from. */
	goalRequirements?: GoalRequirements;
	/** Recurring weekdays of a goal-based plan; deliberately no minutes. */
	goalDays?: readonly GoalAvailableDay[];
	/** The assessment the goal-based plan was generated from, gaps included. */
	goalAssessment?: GoalAssessment;
	/**
	 * What the athlete had shown when the goal-based plan started: where its line to the goal
	 * begins. Absent on plans saved before replanning continued that line.
	 */
	goalStart?: CapacityVector;
	/** The template the goal-based plan was generated from; the change-goal form preselects it. */
	goalTemplateId?: string;
}>;

/** A null session is an explained recommendation to do no planned work, not a lookup failure. */
export type CoachDecision = Readonly<{
	id: ID;
	planId: ID;
	date: string;
	at: number;
	session: PlannedSession | null;
	explanation: string;
	confidence: Plan['confidence'];
	appliedRules: readonly AppliedRule[];
}>;

/**
 * A saved activity on the athlete's calendar day, as the plan calendar shows it next to the
 * planned sessions. Missing measurements stay null; simulated activities are listed, not counted.
 */
export type DoneActivity = Readonly<{
	id: ID;
	sport: SportId;
	day: string;
	durationMinutes: number | null;
	tss: number | null;
	simulated: boolean;
	/** The title its source gave it; null when it has none. */
	name: string | null;
}>;

/** Analysis measurements for a single review; zero is observed, null is unavailable. */
export type RecordingSummary = LoadSource &
	Readonly<{
		id: ID;
		durationMinutes: number | null;
		tss: number | null;
		/** The planned session the cockpit linked this recording to; null or absent when none. */
		plannedSessionId?: ID | null;
	}>;

/**
 * Actual minus prescribed. Keep both load values even when their methods
 * differ and subtraction would be meaningless. The source describes the recording.
 */
export type SessionReview = LoadSource &
	Readonly<{
		plannedLoadMethod?: LoadStrategy;
		id: ID;
		planId: ID;
		plannedSessionId: ID;
		recordingId: ID;
		at: number;
		plannedMinutes: number;
		actualMinutes: number | null;
		minutesDelta: number | null;
		plannedTss: number | null;
		actualTss: number | null;
		tssDelta: number | null;
		explanation: string;
		confidence: Plan['confidence'];
		appliedRules: readonly AppliedRule[];
	}>;

/** Unlinked recordings still count in time windows; only an explicit link can complete a session. */
export type AdaptationRecording = LoadSource &
	Readonly<{
		id: ID;
		recordedAt: number;
		plannedSessionId: ID | null;
		durationMinutes: number | null;
		tss: number | null;
		/** Denominator for polarization; Z5+ is already included in Z4+. */
		zoneMinutesTotal: number | null;
		z1z2Minutes: number | null;
		z4plusMinutes: number | null;
		z5plusMinutes: number | null;
		measuredHighZone?: Readonly<{ seconds: number; firstAt: number; lastAt: number }>;
		sessionRpe: number | null;
	}>;

/** Same-observation Hooper items on a 1–7 scale; missing items prevent a composite score. */
export type WellnessCheckIn = Readonly<{
	at: number;
	/** The athlete's local calendar day of the check-in, when the evidence reader supplies it. */
	day?: string;
	sleep: number | null;
	fatigue: number | null;
	stress: number | null;
	soreness: number | null;
}>;

/** Coverage of the requested interval is independent of missing fields in individual observations. */
export type AdaptationEvidence = Readonly<{
	recordings: readonly AdaptationRecording[];
	wellness: readonly WellnessCheckIn[];
	recordingsComplete: boolean;
	/**
	 * Earliest epoch ms from which every recording is known, when coverage starts
	 * inside the requested interval. Windows starting earlier remain incomplete.
	 */
	recordingsCompleteFrom?: number | null;
	wellnessComplete: boolean;
	/** The athlete's local calendar day of the window's end, when the reader supplies it. */
	localDay?: string;
	/** Morning readings by local day for the 60 days ending at `morningDay`. */
	morning?: readonly MorningHrv[];
	/** The local day of the window's end, which the morning readings are counted to. */
	morningDay?: string;
}>;

/** One morning's overnight values from a device; null when not measured. */
export type MorningHrv = Readonly<{
	/** Local day, YYYY-MM-DD. */
	day: string;
	/** rMSSD in ms. */
	hrv: number | null;
	restingHr: number | null;
}>;

type AuditEntryBase = Readonly<{
	id: ID;
	planId: ID;
	at: number;
	explanation: string;
	confidence: Plan['confidence'];
	appliedRules: readonly AppliedRule[];
}>;

/** Who asked for an AI-authored coaching write: the advisor's model and the tool call. */
export type AuditSource = Readonly<{ kind: 'ai'; model: string; toolCallId: string }>;

/** Audit entry written when a plan is generated. */
export type PlanGeneratedAuditEntry = AuditEntryBase &
	Readonly<{ kind: 'plan-generated'; source?: AuditSource }>;
/** Audit entry for one coach decision, written once even if the decision is asked again. */
export type CoachDecisionAuditEntry = AuditEntryBase & Readonly<{ kind: 'coach-decision-made' }>;
/** Audit entry for the review of a saved ride against its planned session. */
export type SessionReviewAuditEntry = SessionReview & Readonly<{ kind: 'session-reviewed' }>;
/** An evaluation may leave the revision unchanged; skipped checks are distinct from applied rules. */
export type PlanAdaptedAuditEntry = AuditEntryBase &
	Readonly<{
		kind: 'plan-adapted';
		fromRevision: number;
		toRevision: number;
		missedSessionIds: readonly ID[];
		changedSessionIds: readonly ID[];
		unavailableRules: readonly AppliedRule[];
		/** One line per changed session or weekly target, for replans. */
		changes?: readonly string[];
		/**
		 * AI-authored revisions record who asked: the advisor's model and the tool call
		 * that made the change. Absent on deterministic coach writes.
		 */
		source?: AuditSource;
		/** Coach rules an AI revision went past; absent on deterministic coach writes. */
		overriddenRules?: readonly AppliedRule[];
	}>;
/** Standalone warning evaluation; this entry never changes the plan or its revision. */
export type GoalWarningAuditEntry = AuditEntryBase &
	Readonly<{
		kind: 'goal-warnings';
		planRevision: number;
		warnings: readonly GuardrailWarning[];
	}>;
/** Every kind of entry in the coach audit log, the trail behind each coaching change. */
export type AuditEntry =
	| PlanGeneratedAuditEntry
	| CoachDecisionAuditEntry
	| SessionReviewAuditEntry
	| PlanAdaptedAuditEntry
	| GoalWarningAuditEntry;
