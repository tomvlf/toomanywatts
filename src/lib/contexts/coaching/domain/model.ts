// SPDX-License-Identifier: Apache-2.0
/**
 * @file What a training plan is made of: weeks, sessions, the goal, the facts it was based on, and the
 * record of every decision.
 */

import type { ID } from '$lib/shared-kernel/types';
import type { LoadStrategy, SportId } from '$lib/shared-kernel/sports';
import type {
	CapacityVector,
	GoalAssessment,
	GoalAvailableDay,
	GoalRequirements,
	GoalRoute,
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
/**
 * One sport per weekday (Sunday = 0); minutes are an upper bound, not a booking. At most one
 * day may carry `longest`: the day the athlete says can hold the week's longest session.
 */
export type Availability = Readonly<{
	weekday: number;
	minutes: number;
	sport?: SportId;
	/** True on the day that can be the longest; the planner puts the longest session there. */
	longest?: boolean;
}>;
/** Legacy untagged data means cycling with powerTSS. Other sports need an explicit method. */
export type LoadSource = Readonly<{ sport?: SportId; loadMethod?: LoadStrategy }>;
/** Explicit percentages of total measured zone time, leaving room for Z3. */
export type PolarizationTargets = Readonly<{
	/** The share of easy time, in percent. */
	z1z2Percent: number;
	/** The share of hard time, in percent. */
	z4plusPercent: number;
}>;

/** One sport's dated history. The provider assesses sufficiency; the coach also checks freshness. */
export type PlanningEvidence = LoadSource &
	Readonly<{
		/** Explicit confirmation of a sport-specific threshold for a non-power estimate. */
		calibrated?: boolean;
		/** The day these facts are about; null when there are none. */
		asOf: string | null;
		/** Whether there is enough history to plan on. */
		sufficiency: 'supported' | 'limited' | 'missing';
		/** The power the athlete can hold for about an hour; null when unknown. */
		ftpWatts: number | null;
		/** Pace sports: threshold pace (s/km) in effect at `asOf`, and where it came from. */
		thresholdPaceSeconds?: number | null;
		/** Where that pace comes from. */
		thresholdPaceSource?: 'entered' | 'estimated' | 'session' | null;
		/** Minutes a week lately; null when unknown. */
		recentWeeklyMinutes: number | null;
		/** Training load a week lately; null when unknown. */
		recentWeeklyTss: number | null;
		/** The longest session lately, in minutes; null when unknown. */
		longestSessionMinutes: number | null;
		/**
		 * Acute (7-day) and chronic (42-day) weighted load for this sport and method,
		 * ending at `asOf` — the PMC fatigue/fitness pair the taper individualization
		 * reads. Optional: plans saved before these existed carry neither.
		 */
		acuteTss?: number | null;
		/** The slow average of the load: fitness. */
		chronicTss?: number | null;
	}>;

/** Main physiological target of a calibrated catalog workout; Coaching's own vocabulary. */
export type TrainingEmphasis =
	'recovery' | 'endurance' | 'tempo' | 'sweetspot' | 'threshold' | 'vo2' | 'anaerobic' | 'test';

/** Prescription metadata supplied through a port, not a copy of a foreign workout. */
export type WorkoutReference = LoadSource &
	Readonly<{
		/** The unique name of the workout. */
		id: ID;
		/** How long it takes, in minutes. */
		minutes: number;
		/** Easy or hard. */
		intensity: 'easy' | 'hard';
		/** The training load; null when unknown. */
		estimatedTss: number | null;
		/** This row fills an authored planning slot while its real duration is unknown. */
		planningSlot?: 'css-test';
		/** Null or absent for workouts without calibration; selection then ignores emphasis. */
		emphasis?: TrainingEmphasis | null;
	}>;

/** One primary history plus optional histories for distinct sports, keyed by sport rather than slot. */
export type GeneratePlanInput = Readonly<{
	/** The unique name of the new plan. */
	id: ID;
	/** The goal. */
	goal: GoalEvent;
	/** The first day of the plan. */
	startDate: string;
	/** The days the athlete can train, and how long. */
	availability: readonly Availability[];
	/** Optional lower weekly ceiling; without it the days' total is the ceiling. */
	weeklyMinutes?: number;
	/** Legacy self-rated volume band; new plans leave it out and are capped by their days. */
	volumeTier?: VolumeTier;
	/** How the season builds up. */
	periodization: Periodization;
	/** The plan this one replaces after a goal or day change; the old plan stays saved. */
	replaces?: ID;
	/** The facts about the main sport. */
	evidence: PlanningEvidence;
	/** The facts about the other sports. */
	sportEvidence?: readonly PlanningEvidence[];
	/** How much must be easy and how much hard; null without such a wish. */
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
		/** The unique name of the session. */
		id: ID;
		/** The day. */
		date: string;
		/** What became of it; "withheld" means the coach held it back. */
		status: 'planned' | 'completed' | 'missed' | 'withheld';
		/** The phase of the plan. */
		phase: Phase;
		/** The workout to do. */
		workoutId: ID;
		/** Planned minutes. */
		minutes: number;
		/** Easy or hard. */
		intensity: 'easy' | 'hard';
		/** The training load it should give; null when unknown. */
		estimatedTss: number | null;
		/** The rules that led to it. */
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
	/** The sport. */
	sport: SportId;
	/** How the load is measured. */
	loadMethod: LoadStrategy;
	/** The most the week should hold; null when unknown. */
	targetTss: number | null;
	/** What the sessions add up to; null when unknown. */
	scheduledTss: number | null;
}>;

/**
 * Inclusive microcycle of at most seven days. Minutes span sports; scalar TSS
 * is null for mixed plans. Older single-sport weeks may lack the breakdown.
 */
export type PlanWeek = Readonly<{
	/** The unique name of the week. */
	id: ID;
	/** Its first day. */
	startDate: string;
	/** Its last day. */
	endDate: string;
	/** The phase of the plan. */
	phase: Phase;
	/** The most minutes the week should hold. */
	targetMinutes: number;
	/** The minutes of the sessions in it. */
	scheduledMinutes: number;
	/** The most training load the week should hold; null when unknown. */
	targetTss: number | null;
	/** The load of the sessions in it; null when unknown. */
	scheduledTss: number | null;
	/** The load, sport by sport. */
	sportLoads?: readonly SportLoad[];
	/** How much the week may grow, as a share. */
	rampRate: number;
	/** The sessions. */
	sessions: readonly PlannedSession[];
	/** The rules that led to it. */
	appliedRules: readonly AppliedRule[];
}>;

/** Generated schedule and its original inputs. Revision changes do not reset generation time. */
export type Plan = Readonly<{
	/** The unique name of the plan. */
	id: ID;
	/** The goal. */
	goal: GoalEvent;
	/** The first day. */
	startDate: string;
	/** When it was made, in Unix milliseconds. */
	generatedAt: number;
	/** Goes up by one with every change. */
	revision: number;
	/** Starting phase, not a live indication of the rider's current phase. */
	phase: Phase;
	/** How the season builds up. */
	periodization: Periodization;
	/** Legacy self-rated volume band; absent on plans capped only by their days. */
	volumeTier?: VolumeTier;
	/** Requested weekly ceiling; absent when the days' total is the ceiling, and on plans
	 * generated before replanning existed (those have a volume tier). */
	weeklyMinutes?: number;
	/** The plan this one replaced; absent on a first plan. */
	replaces?: ID;
	/** The days the athlete can train, and how long. */
	availability: readonly Availability[];
	/** How much must be easy and how much hard; null without such a wish. */
	polarizationTargets: PolarizationTargets | null;
	/** The facts about the main sport. */
	evidence: PlanningEvidence;
	/** The facts about the other sports. */
	sportEvidence?: readonly PlanningEvidence[];
	/** How sure the coach is. */
	confidence: 'low' | 'medium';
	/** The weeks, in order. */
	weeks: readonly PlanWeek[];
	/** All workouts the plan uses. */
	workoutIds: readonly ID[];
	/** The rules that led to it. */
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
	/** The athlete's own road, on a plan made for one; its numbers replace those of a template. */
	goalRoute?: GoalRoute;
}>;

/** A null session is an explained recommendation to do no planned work, not a lookup failure. */
export type CoachDecision = Readonly<{
	/** The unique name of the decision. */
	id: ID;
	/** The plan. */
	planId: ID;
	/** The day it is about. */
	date: string;
	/** When it was made, in Unix milliseconds. */
	at: number;
	/** The session to do; null means rest. */
	session: PlannedSession | null;
	/** The reason in words. */
	explanation: string;
	/** How sure the coach is. */
	confidence: Plan['confidence'];
	/** The rules that led to it. */
	appliedRules: readonly AppliedRule[];
}>;

/**
 * A saved activity on the athlete's calendar day, as the plan calendar shows it next to the
 * planned sessions. Missing measurements stay null; simulated activities are listed, not counted.
 */
export type DoneActivity = Readonly<{
	/** The unique name of the activity. */
	id: ID;
	/** The sport. */
	sport: SportId;
	/** The day. */
	day: string;
	/** How long, in minutes; null when unknown. */
	durationMinutes: number | null;
	/** The training load; null when unknown. */
	tss: number | null;
	/** Whether it came from the simulator. */
	simulated: boolean;
	/** The title its source gave it; null when it has none. */
	name: string | null;
}>;

/** Analysis measurements for a single review; zero is observed, null is unavailable. */
export type RecordingSummary = LoadSource &
	Readonly<{
		/** The unique name of the activity. */
		id: ID;
		/** How long, in minutes; null when unknown. */
		durationMinutes: number | null;
		/** The training load; null when unknown. */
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
		/** How the planned load was measured. */
		plannedLoadMethod?: LoadStrategy;
		/** The unique name of the comparison. */
		id: ID;
		/** The plan. */
		planId: ID;
		/** The planned session. */
		plannedSessionId: ID;
		/** The recorded activity. */
		recordingId: ID;
		/** When it was compared, in Unix milliseconds. */
		at: number;
		/** Planned minutes. */
		plannedMinutes: number;
		/** Real minutes; null when unknown. */
		actualMinutes: number | null;
		/** The difference in minutes; null when unknown. */
		minutesDelta: number | null;
		/** Planned load; null when unknown. */
		plannedTss: number | null;
		/** Real load; null when unknown. */
		actualTss: number | null;
		/** The difference in load; null when unknown. */
		tssDelta: number | null;
		/** The result in words. */
		explanation: string;
		/** How sure the coach is. */
		confidence: Plan['confidence'];
		/** The rules that were used. */
		appliedRules: readonly AppliedRule[];
	}>;

/** Unlinked recordings still count in time windows; only an explicit link can complete a session. */
export type AdaptationRecording = LoadSource &
	Readonly<{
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
		/** Denominator for polarization; Z5+ is already included in Z4+. */
		zoneMinutesTotal: number | null;
		/** Easy minutes, in zones 1 and 2; null when unknown. */
		z1z2Minutes: number | null;
		/** Hard minutes, in zone 4 and higher; null when unknown. */
		z4plusMinutes: number | null;
		/** Very hard minutes, in zone 5 and higher; null when unknown. */
		z5plusMinutes: number | null;
		/** Measured time above the threshold, and between which moments. */
		measuredHighZone?: Readonly<{ seconds: number; firstAt: number; lastAt: number }>;
		/** How hard it felt, from 0 to 10; null when not given. */
		sessionRpe: number | null;
	}>;

/** Same-observation Hooper items on a 1–7 scale; missing items prevent a composite score. */
export type WellnessCheckIn = Readonly<{
	/** When, in Unix milliseconds. */
	at: number;
	/** The athlete's local calendar day of the check-in, when the evidence reader supplies it. */
	day?: string;
	/** How badly the athlete slept, from 1 to 7; null when not given. */
	sleep: number | null;
	/** How tired they are, from 1 to 7; null when not given. */
	fatigue: number | null;
	/** How much stress they have, from 1 to 7; null when not given. */
	stress: number | null;
	/** How sore their muscles are, from 1 to 7; null when not given. */
	soreness: number | null;
}>;

/** Coverage of the requested interval is independent of missing fields in individual observations. */
export type AdaptationEvidence = Readonly<{
	/** The recorded activities. */
	recordings: readonly AdaptationRecording[];
	/** The check-ins. */
	wellness: readonly WellnessCheckIn[];
	/** Whether every activity in this time is known. */
	recordingsComplete: boolean;
	/**
	 * Earliest epoch ms from which every recording is known, when coverage starts
	 * inside the requested interval. Windows starting earlier remain incomplete.
	 */
	recordingsCompleteFrom?: number | null;
	/** Whether every check-in in this time is known. */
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
	/** Heartbeats per minute at rest; null when not measured. */
	restingHr: number | null;
}>;

/** What every entry in the coach's record has. */
type AuditEntryBase = Readonly<{
	/** The unique name of the entry. */
	id: ID;
	/** The plan. */
	planId: ID;
	/** When, in Unix milliseconds. */
	at: number;
	/** The reason in words. */
	explanation: string;
	/** How sure the coach is. */
	confidence: Plan['confidence'];
	/** The rules that were used. */
	appliedRules: readonly AppliedRule[];
}>;

/** Who asked for an AI-authored coaching write: the advisor's model and the tool call. */
export type AuditSource = Readonly<{ kind: 'ai'; model: string; toolCallId: string }>;

/** Audit entry written when a plan is generated. */
export type PlanGeneratedAuditEntry = AuditEntryBase &
	/** The kind of entry, and which model asked for it when the chat did. */
	Readonly<{ kind: 'plan-generated'; source?: AuditSource }>;
/** Audit entry for one coach decision, written once even if the decision is asked again. */
export type CoachDecisionAuditEntry = AuditEntryBase & Readonly<{ kind: 'coach-decision-made' }>;
/** Audit entry for the review of a saved ride against its planned session. */
export type SessionReviewAuditEntry = SessionReview & Readonly<{ kind: 'session-reviewed' }>;
/** An evaluation may leave the revision unchanged; skipped checks are distinct from applied rules. */
export type PlanAdaptedAuditEntry = AuditEntryBase &
	Readonly<{
		/** The kind of entry. */
		kind: 'plan-adapted';
		/** The version of the plan before. */
		fromRevision: number;
		/** The version of the plan after. */
		toRevision: number;
		/** The sessions that were missed. */
		missedSessionIds: readonly ID[];
		/** The sessions that changed. */
		changedSessionIds: readonly ID[];
		/** Earlier session reviews invalidated because their activity was deleted. */
		invalidatedReviewIds?: readonly ID[];
		/** The checks that could not run, and why. */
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
		/** The kind of entry. */
		kind: 'goal-warnings';
		/** The version of the plan that was checked. */
		planRevision: number;
		/** The warnings. */
		warnings: readonly GuardrailWarning[];
	}>;
/** Audit entry written when a plan is imported from Intervals.icu as the first local revision. */
export type PlanImportedAuditEntry = AuditEntryBase &
	Readonly<{
		/** The kind of entry. */
		kind: 'plan-imported';
		/** The remote the plan was imported from. */
		source: 'intervals.icu';
		/** The plan revision on the remote. */
		remoteRevision: number;
	}>;
/** Every kind of entry in the coach audit log, the trail behind each coaching change. */
export type AuditEntry =
	| PlanGeneratedAuditEntry
	| CoachDecisionAuditEntry
	| SessionReviewAuditEntry
	| PlanAdaptedAuditEntry
	| GoalWarningAuditEntry
	| PlanImportedAuditEntry;
