import type { ID } from '$lib/shared-kernel/types';
import type { LoadStrategy, SportId } from '$lib/shared-kernel/sports';

export type Phase = 'base' | 'build' | 'peak' | 'taper' | 'recovery';
export type Periodization = 'linear' | 'block' | 'reverse-linear' | 'polarized' | 'pyramidal';
export type VolumeTier = 'low' | 'medium' | 'high';
export type AppliedRule = Readonly<{ id: string; explanation: string }>;
export type GoalEvent = Readonly<{ id: ID; name: string; date: string; priority: 'A' | 'B' | 'C' }>;
export type Availability = Readonly<{ weekday: number; minutes: number; sport?: SportId }>;
export type LoadSource = Readonly<{ sport?: SportId; loadMethod?: LoadStrategy }>;
export type PolarizationTargets = Readonly<{
	z1z2Percent: number;
	z4plusPercent: number;
}>;

export type PlanningEvidence = LoadSource &
	Readonly<{
		/** Explicit confirmation of a sport-specific threshold for a non-power estimate. */
		calibrated?: boolean;
		asOf: string | null;
		sufficiency: 'supported' | 'limited' | 'missing';
		ftpWatts: number | null;
		recentWeeklyMinutes: number | null;
		recentWeeklyTss: number | null;
		longestSessionMinutes: number | null;
	}>;

/** Prescription metadata supplied through a port, not a copy of a foreign workout. */
export type WorkoutReference = LoadSource &
	Readonly<{
		id: ID;
		minutes: number;
		intensity: 'easy' | 'hard';
		estimatedTss: number | null;
	}>;

export type GeneratePlanInput = Readonly<{
	id: ID;
	goal: GoalEvent;
	startDate: string;
	availability: readonly Availability[];
	weeklyMinutes: number;
	volumeTier: VolumeTier;
	periodization: Periodization;
	evidence: PlanningEvidence;
	sportEvidence?: readonly PlanningEvidence[];
	polarizationTargets?: PolarizationTargets | null;
}>;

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
	}>;

export type SportLoad = Readonly<{
	sport: SportId;
	loadMethod: LoadStrategy;
	targetTss: number | null;
	scheduledTss: number | null;
}>;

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

export type Plan = Readonly<{
	id: ID;
	goal: GoalEvent;
	startDate: string;
	generatedAt: number;
	revision: number;
	phase: Phase;
	periodization: Periodization;
	volumeTier: VolumeTier;
	availability: readonly Availability[];
	polarizationTargets: PolarizationTargets | null;
	evidence: PlanningEvidence;
	sportEvidence?: readonly PlanningEvidence[];
	confidence: 'low' | 'medium';
	weeks: readonly PlanWeek[];
	workoutIds: readonly ID[];
	appliedRules: readonly AppliedRule[];
}>;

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

export type RecordingSummary = LoadSource &
	Readonly<{
		id: ID;
		durationMinutes: number | null;
		tss: number | null;
	}>;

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

export type AdaptationRecording = LoadSource &
	Readonly<{
		id: ID;
		recordedAt: number;
		plannedSessionId: ID | null;
		durationMinutes: number | null;
		tss: number | null;
		zoneMinutesTotal: number | null;
		z1z2Minutes: number | null;
		z4plusMinutes: number | null;
		z5plusMinutes: number | null;
		sessionRpe: number | null;
	}>;

export type WellnessCheckIn = Readonly<{
	at: number;
	sleep: number | null;
	fatigue: number | null;
	stress: number | null;
	soreness: number | null;
}>;

export type AdaptationEvidence = Readonly<{
	recordings: readonly AdaptationRecording[];
	wellness: readonly WellnessCheckIn[];
	recordingsComplete: boolean;
	wellnessComplete: boolean;
}>;

type AuditEntryBase = Readonly<{
	id: ID;
	planId: ID;
	at: number;
	explanation: string;
	confidence: Plan['confidence'];
	appliedRules: readonly AppliedRule[];
}>;

export type PlanGeneratedAuditEntry = AuditEntryBase & Readonly<{ kind: 'plan-generated' }>;
export type CoachDecisionAuditEntry = AuditEntryBase & Readonly<{ kind: 'coach-decision-made' }>;
export type SessionReviewAuditEntry = SessionReview & Readonly<{ kind: 'session-reviewed' }>;
export type PlanAdaptedAuditEntry = AuditEntryBase &
	Readonly<{
		kind: 'plan-adapted';
		fromRevision: number;
		toRevision: number;
		missedSessionIds: readonly ID[];
		changedSessionIds: readonly ID[];
		unavailableRules: readonly AppliedRule[];
	}>;
export type AuditEntry =
	| PlanGeneratedAuditEntry
	| CoachDecisionAuditEntry
	| SessionReviewAuditEntry
	| PlanAdaptedAuditEntry;
