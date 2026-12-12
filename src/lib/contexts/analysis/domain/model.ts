import type { ID } from '$lib/shared-kernel/types';
import type { LoadStrategy, SportId, SportRegistry } from '$lib/shared-kernel/sports';

/** One measured second. Pauses and missing seconds break contiguous windows. */
export type Observation = Readonly<{
	at: number;
	power: number | null;
	speedMps: number | null;
	grade: number | null;
	hr: number | null;
	cadence: number | null;
}>;
export type Thresholds = { ftp?: number; paceSeconds?: number; hr?: number };
export type PerformanceInput = {
	sport: SportId;
	registry?: SportRegistry;
	samples: readonly Observation[];
	thresholds: Thresholds;
};
export type Effort = { seconds: number; value: number };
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
};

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
