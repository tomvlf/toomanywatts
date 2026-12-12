// SPDX-License-Identifier: Apache-2.0
import type { ID } from '$lib/shared-kernel/types';
import type { LoadStrategy, SportId, SportRegistry } from '$lib/shared-kernel/sports';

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
export type PerformanceInput = {
	sport: SportId;
	registry?: SportRegistry;
	samples: readonly Observation[];
	thresholds: Thresholds;
};
/** Best mean output for a duration, expressed as watts or seconds/km for display. */
export type Effort = { seconds: number; value: number };
/** Optional fields let consumers distinguish an unsupported metric from an inconclusive one. */
export type Performance = {
	powerCurve?: Effort[];
	paceCurve?: Effort[];
	bestEfforts?: Effort[];
	distanceEfforts?: { metres: number; seconds: number }[];
	decoupling?: number | null;
	eddington?: number | null;
	tss: number | null;
	loadMethod: LoadStrategy;
	loadReason?: string;
	measuredHighZone?: MeasuredHighZone;
};

/** Observed cycling seconds above 105% FTP and the inclusive bounds of those observations. */
export type MeasuredHighZone = Readonly<{ seconds: number; firstAt: number; lastAt: number }>;

/**
 * Persisted activity keyed by the recording ID, not the Riding session ID. A historical
 * summary can support coaching review even when no raw samples or curve data survive.
 */
export type Recording = Readonly<{
	id: ID;
	simulated?: boolean;
	sport?: SportId;
	loadMethod?: LoadStrategy;
	performance?: Performance;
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
}>;
