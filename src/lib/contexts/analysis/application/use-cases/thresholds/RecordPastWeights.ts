// SPDX-License-Identifier: Apache-2.0
/**
 * @file Saves body weights of earlier days.
 */

import { err, ok, type ClockPort, type ID, type Result } from '$lib/shared-kernel/types';
import type { EventBus } from '$lib/shared-kernel/events';
import { defaultSport } from '$lib/shared-kernel/sports';
import type { ThresholdHistoryRepository } from '../../../domain/ports';
import { thresholdEntryId, weighedEntries, withThresholdValue } from '../../../domain/thresholds';
import { checkThresholdEntry } from './RecordThresholdEntry';
import '../../../domain/events';

/** The body weight of one UTC day, `YYYY-MM-DD`, as a connected service reported it. */
export type PastWeight = Readonly<{ day: string; weightKg: number }>;

/**
 * Add weights of earlier days in one go. A day that already has a weight, in whichever
 * sport's entry, keeps it; the thresholds of a day stay as they are. A weight out of range or
 * on an invalid or future day is left out. Weight never changes load, so this announces
 * WeightsChanged once instead of ThresholdsChanged, which would analyze years of
 * activities again. Returns how many days got a weight.
 */
export function RecordPastWeights(
	repo: ThresholdHistoryRepository,
	clock: ClockPort,
	bus: EventBus
) {
	return async (weights: readonly PastWeight[]): Promise<Result<number>> => {
		const at = clock.now();
		if (!Number.isFinite(at)) return err('The clock returned an invalid time.');
		let weighed: Set<number>;
		try {
			weighed = new Set(weighedEntries(await repo.list()).map((entry) => entry.effectiveFrom));
		} catch (error) {
			return err(`Cannot read your body weight: ${String(error)}`);
		}
		const none = { ftp: null, paceSeconds: null, hr: null };
		const wanted = new Map<ID, Readonly<{ effectiveFrom: number; weightKg: number }>>();
		for (const { day, weightKg } of weights) {
			const checked = checkThresholdEntry(
				{ sport: defaultSport, effectiveFrom: day, ...none, weightKg },
				at
			);
			if (!checked.ok || weighed.has(checked.value.effectiveFrom)) continue;
			const { effectiveFrom } = checked.value;
			wanted.set(thresholdEntryId(defaultSport, effectiveFrom), {
				effectiveFrom,
				weightKg: checked.value.weightKg!
			});
		}
		if (!wanted.size) return ok(0);
		const written = await repo.update([...wanted.keys()], (stored, id) => {
			if (stored?.weightKg != null) return null;
			const { effectiveFrom, weightKg } = wanted.get(id)!;
			const base = stored ?? { id, sport: defaultSport, effectiveFrom, ...none, enteredAt: at };
			return withThresholdValue(base, 'weightKg', weightKg, at);
		});
		if (written.ok && written.value) bus.emit('WeightsChanged', { days: written.value });
		return written;
	};
}
