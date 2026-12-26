// SPDX-License-Identifier: Apache-2.0
/**
 * @file Passes thresholds and weight on to the part of the app that keeps them.
 */

import { ok, type Result } from '$lib/shared-kernel/types';
import type { ThresholdEntry, ThresholdEntryInput } from '$lib/contexts/analysis/application/dto';
import type { RideThresholds } from '../../domain/ports';

/** The sport these thresholds are for. */
const RIDE = 'ride';
/** The calendar day of a moment. */
const dayOf = (at: number) => new Date(at).toISOString().slice(0, 10);

/**
 * Reach Analysis's dated thresholds through its published query and command only. Entries
 * are dated by UTC day there, which is the day string here.
 */
export const analysisRideThresholds = (deps: {
	/** Reads all dated thresholds. */
	readHistory: (sport: string) => Promise<Result<ThresholdEntry[]>>;
	/** Reads the weight on a day. */
	readBodyWeight: (at: number) => Promise<Result<number | null>>;
	/** Stores one entry. */
	record: (input: ThresholdEntryInput) => Promise<Result<ThresholdEntry>>;
}): RideThresholds => ({
	/** The thresholds the app has for riding. */
	async history() {
		const read = await deps.readHistory(RIDE);
		if (!read.ok) return read;
		return ok(
			read.value.map((entry) => ({
				day: dayOf(entry.effectiveFrom),
				ftp: entry.ftp,
				paceSeconds: entry.paceSeconds,
				hr: entry.hr,
				weightKg: entry.weightKg ?? null
			}))
		);
	},
	weightOn: (day) => deps.readBodyWeight(Date.parse(`${day}T00:00:00Z`)),
	/** Stores thresholds that came from Intervals.icu. */
	async record(entry) {
		const saved = await deps.record({
			sport: RIDE,
			effectiveFrom: entry.day,
			ftp: entry.ftp,
			paceSeconds: entry.paceSeconds,
			hr: entry.hr,
			weightKg: entry.weightKg
		});
		return saved.ok ? ok(undefined) : saved;
	}
});
