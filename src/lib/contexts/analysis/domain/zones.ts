// SPDX-License-Identifier: Apache-2.0
/**
 * @file Divides effort into training zones, from very easy to as hard as possible.
 */

import type { SportId } from '$lib/shared-kernel/sports';

/**
 * Training zones derived from a threshold. Heart rate and pace follow Joe Friel's tables
 * ("Quick Guide to Setting Zones", TrainingPeaks): zones 1 to 4, then 5a, 5b and 5c above
 * threshold. Power follows Andrew Coggan's seven levels of FTP. Zones are a description of
 * the athlete's thresholds, never a target or a prescription.
 */
export type TrainingZone = Readonly<{
	/** `1` to `4`, `5a`, `5b` or `5c` for heart rate and pace; `1` to `7` for power. */
	id: string;
	/** The name on screen. */
	name: string;
	/**
	 * Inclusive lower and upper bound in the threshold's unit (bpm, watts, or seconds per km
	 * for pace). Null means open-ended: zone 1 has no lower heart rate or power, the top zone
	 * no upper one; for pace, zone 1 has no slowest pace and zone 5c no fastest.
	 */
	low: number | null;
	/** The upper edge of the zone; see above. */
	high: number | null;
}>;

/** The names of the zones for heart rate and pace. */
const NAMES = [
	['1', 'Recovery'],
	['2', 'Aerobic'],
	['3', 'Tempo'],
	['4', 'Sub-threshold'],
	['5a', 'Super-threshold'],
	['5b', 'Aerobic capacity'],
	['5c', 'Anaerobic capacity']
] as const;

/**
 * Lower bounds of zones 2 to 5c as a share of threshold heart rate. Friel's cycling table
 * starts zone 2 lower than his running table; from zone 4 up they are the same.
 */
const HR_BOUNDS: Readonly<Partial<Record<SportId, readonly number[]>>> = {
	ride: [0.81, 0.9, 0.94, 1.0, 1.03, 1.06],
	run: [0.85, 0.9, 0.95, 1.0, 1.03, 1.06]
};

/**
 * Boundaries between zones 1|2 to 5b|5c as a share of threshold pace time per km, slowest
 * first. Friel's run pace table overlaps zones 4 and 5a at 99-100%; the boundary is put at
 * threshold pace itself so that, like heart rate, zone 5a starts at threshold.
 */
const PACE_BOUNDS = [1.29, 1.14, 1.06, 1.0, 0.97, 0.9];
/** Friel's pace table is a running table. */
const PACE_SPORTS: readonly SportId[] = ['run'];

/** The names of the zones for power. */
const POWER_NAMES = [
	['1', 'Active recovery'],
	['2', 'Endurance'],
	['3', 'Tempo'],
	['4', 'Lactate threshold'],
	['5', 'VO2max'],
	['6', 'Anaerobic capacity'],
	['7', 'Neuromuscular power']
] as const;

/**
 * Limits between power levels 1|2 to 6|7 in % of FTP (Allen and Coggan, "Training and Racing
 * with a Power Meter"). Level 2 starts at 55%; every other limit is the last percent of the
 * level below it, as in the stored zone minutes. In whole percents these are the floors that
 * colour the workout profiles, so a workout, the athlete's watts and a ridden activity agree.
 */
export const POWER_LIMITS = [55, 75, 90, 105, 120, 150] as const;

/** The lowest whole watt of the level that starts at one of the limits. */
export const firstWatt = (limit: number, ftp: number) =>
	limit === POWER_LIMITS[0] ? Math.ceil((limit * ftp) / 100) : Math.floor((limit * ftp) / 100) + 1;

/** Power level 1 to 7 of a reading, for a positive FTP. */
export const powerLevel = (watts: number, ftp: number) =>
	1 +
	POWER_LIMITS.filter((limit, i) =>
		i === 0 ? watts * 100 >= limit * ftp : watts * 100 > limit * ftp
	).length;

/** Coggan's levels were set for cycling power. */
const POWER_SPORTS: readonly SportId[] = ['ride'];

/** A kind of training zone the app can derive from a threshold. */
export type ZoneKind = 'heartRate' | 'pace' | 'power';

/**
 * Which zone tables exist for a sport. A sport registered later has none until a table
 * written for it is added here: borrowing another sport's table would show zones nobody
 * set for that sport.
 */
export function zoneTables(sport: SportId): Readonly<Record<ZoneKind, boolean>> {
	return {
		heartRate: Object.hasOwn(HR_BOUNDS, sport),
		pace: PACE_SPORTS.includes(sport),
		power: POWER_SPORTS.includes(sport)
	};
}

/** Whether a value is a real number above zero. */
const valid = (value: number) => Number.isFinite(value) && value > 0;

/**
 * Heart rate zones in whole bpm from a threshold heart rate. Each bound is rounded once and
 * the next zone starts one beat above, so zones neither overlap nor leave gaps. A sport
 * without its own table, or an unusable threshold, has no zones.
 */
export function heartRateZones(sport: SportId, thresholdHr: number): TrainingZone[] | null {
	const table = Object.hasOwn(HR_BOUNDS, sport) ? HR_BOUNDS[sport] : undefined;
	if (!table || !valid(thresholdHr)) return null;
	const bounds = table.map((share) => Math.round(share * thresholdHr));
	return NAMES.map(([id, name], index) => ({
		id,
		name,
		low: index === 0 ? null : bounds[index - 1],
		high: index === NAMES.length - 1 ? null : bounds[index] - 1
	}));
}

/**
 * Pace zones in whole seconds per km from a threshold pace. Slower is a larger number, so
 * `low` is the slowest pace of a zone and `high` its fastest; neighbouring zones share the
 * rounded boundary pace, which belongs to the faster zone. Only running has a pace table.
 */
export function paceZones(sport: SportId, thresholdSeconds: number): TrainingZone[] | null {
	if (!PACE_SPORTS.includes(sport) || !valid(thresholdSeconds)) return null;
	const bounds = PACE_BOUNDS.map((share) => Math.round(share * thresholdSeconds));
	return NAMES.map(([id, name], index) => ({
		id,
		name,
		low: index === 0 ? null : bounds[index - 1],
		high: index === NAMES.length - 1 ? null : bounds[index]
	}));
}

/**
 * Power zones in whole watts from FTP, the watts `powerLevel` puts in each level. The zone
 * below ends one watt under the next, with no overlap or gap. Only cycling has a power table.
 */
export function powerZones(sport: SportId, ftp: number): TrainingZone[] | null {
	if (!POWER_SPORTS.includes(sport) || !valid(ftp)) return null;
	const floors = POWER_LIMITS.map((limit) => firstWatt(limit, ftp));
	return POWER_NAMES.map(([id, name], index) => ({
		id,
		name,
		low: index === 0 ? null : floors[index - 1],
		high: index === POWER_NAMES.length - 1 ? null : floors[index] - 1
	}));
}
