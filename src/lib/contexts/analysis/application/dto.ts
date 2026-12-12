import type { ID } from '$lib/shared-kernel/types';

export type RecordingReviewDto = Readonly<{
	id: ID;
	durationMinutes: number | null;
	tss: number | null;
}>;

export type CoachingAdaptationRecordingDto = Readonly<{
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

export type CoachingWellnessCheckInDto = Readonly<{
	at: number;
	/** Hooper 1-7 scale; null when not reported. */
	sleep: number | null;
	fatigue: number | null;
	stress: number | null;
	soreness: number | null;
}>;

export type CoachingAdaptationEvidenceDto = Readonly<{
	recordings: readonly CoachingAdaptationRecordingDto[];
	wellness: readonly CoachingWellnessCheckInDto[];
	/** True only when the query can account for every recording in the requested interval. */
	recordingsComplete: boolean;
	/** True only when the query can account for every wellness check-in in the requested interval. */
	wellnessComplete: boolean;
}>;
