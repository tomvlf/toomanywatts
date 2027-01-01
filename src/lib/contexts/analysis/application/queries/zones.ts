// SPDX-License-Identifier: Apache-2.0
/**
 * @file Works out the training zones that count now.
 */

import { err, ok, type ClockPort, type Result } from '$lib/shared-kernel/types';
import { getSport, sportId, type SportDescriptor, type SportId } from '$lib/shared-kernel/sports';
import type { ThresholdHistoryRepository } from '../../domain/ports';
import type { Thresholds } from '../../domain/model';
import { resolveThresholds } from '../../domain/thresholds';
import {
	heartRateZones,
	paceZones,
	powerZones,
	zoneTables,
	type TrainingZone,
	type ZoneKind
} from '../../domain/zones';
export { firstWatt, powerLevel, zoneTables } from '../../domain/zones';

/** Zones from one threshold, with the threshold they were derived from. */
export type ZoneSet = Readonly<{ threshold: number; zones: readonly TrainingZone[] }>;

/**
 * One sport's zones from the thresholds in effect now. A sport without a threshold heart
 * rate has no heart rate zones; power zones exist only for watts sports with an FTP and
 * pace zones only for pace sports with a threshold pace. `tables` says which zone tables
 * exist for the sport at all, so a page can tell "no threshold yet" from "no table".
 */
export type SportZones = Readonly<{
	/** The sport. */
	sport: SportId;
	tables: Readonly<Record<ZoneKind, boolean>>;
	/** The heart rate zones; null without a threshold. */
	heartRate: ZoneSet | null;
	/** The power zones; null without a threshold. */
	power: ZoneSet | null;
	/** The pace zones; null without a threshold. */
	pace: ZoneSet | null;
}>;

/** One sport's zones from a set of thresholds; values the sport cannot use give none. */
export function zonesFor(descriptor: SportDescriptor, thresholds: Thresholds): SportZones {
	const unit = descriptor.unit;
	const hr = thresholds.hr ?? null;
	const ftp = unit === 'watts' ? (thresholds.ftp ?? null) : null;
	const pace = unit === 'pace' ? (thresholds.paceSeconds ?? null) : null;
	/** Zones with the limit they were worked out from; null when that limit is unknown. */
	const set = (threshold: number | null, zones: (value: number) => TrainingZone[] | null) => {
		const derived = threshold === null ? null : zones(threshold);
		return threshold !== null && derived ? { threshold, zones: derived } : null;
	};
	return {
		sport: descriptor.id,
		tables: zoneTables(descriptor.id),
		heartRate: set(hr, (value) => heartRateZones(descriptor.id, value)),
		power: set(ftp, (value) => powerZones(descriptor.id, value)),
		pace: set(pace, (value) => paceZones(descriptor.id, value))
	};
}

/** Training zones for one sport, derived from the threshold history at the clock's now. */
export const readCurrentZones =
	(repo: ThresholdHistoryRepository, clock: ClockPort) =>
	async (sport: SportId): Promise<Result<SportZones>> => {
		const descriptor = getSport(sportId(sport));
		if (!descriptor.ok) return descriptor;
		const now = clock.now();
		if (!Number.isFinite(now)) return err('The clock returned an invalid time.');
		try {
			const { thresholds } = resolveThresholds(await repo.list(), descriptor.value.id, now);
			return ok(zonesFor(descriptor.value, thresholds));
		} catch (error) {
			return err(`Cannot read your threshold history: ${String(error)}`);
		}
	};
