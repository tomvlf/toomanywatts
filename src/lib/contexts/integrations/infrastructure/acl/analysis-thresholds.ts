// SPDX-License-Identifier: Apache-2.0
import { ok, type Result } from '$lib/shared-kernel/types';
import type { ThresholdEntry, ThresholdEntryInput } from '$lib/contexts/analysis/application/dto';
import type { RideThresholds } from '../../domain/ports';

const RIDE = 'ride';
const dayOf = (at: number) => new Date(at).toISOString().slice(0, 10);

/**
 * Reach Analysis's dated thresholds through its published query and command only. Entries
 * are dated by UTC day there, which is the day string here.
 */
export const analysisRideThresholds = (deps: {
	readHistory: (sport: string) => Promise<Result<ThresholdEntry[]>>;
	readBodyWeight: (at: number) => Promise<Result<number | null>>;
	record: (input: ThresholdEntryInput) => Promise<Result<ThresholdEntry>>;
}): RideThresholds => ({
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
