// SPDX-License-Identifier: Apache-2.0
import { ok, type Result } from '$lib/shared-kernel/types';
import type { MorningReadingInput } from '$lib/contexts/analysis/application/dto';
import type { MorningReadings } from '../../domain/ports';

/**
 * Reach Analysis's morning readings through its published query and command only, so its
 * range checks, change detection and MorningReadingsRecorded apply. Days are local days on
 * both sides.
 */
export const analysisMorningReadings = (deps: {
	newestDay: () => Promise<Result<string | null>>;
	record: (inputs: readonly MorningReadingInput[]) => Promise<Result<string[]>>;
}): MorningReadings => ({
	newestDay: () => deps.newestDay(),
	async record(days) {
		const saved = await deps.record(
			days.map((day) => ({
				id: day.day,
				source: 'intervals.icu',
				restingHr: day.restingHr,
				hrv: day.hrv,
				sleepSeconds: day.sleepSeconds,
				sleepScore: day.sleepScore
			}))
		);
		return saved.ok ? ok(saved.value) : saved;
	}
});
