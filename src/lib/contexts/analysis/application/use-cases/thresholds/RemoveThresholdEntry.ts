// SPDX-License-Identifier: Apache-2.0
import { err, ok, type ID, type Result } from '$lib/shared-kernel/types';
import type { EventBus } from '$lib/shared-kernel/events';
import type { ThresholdHistoryRepository } from '../../../domain/ports';
import '../../../domain/events';

/**
 * Delete one dated threshold entry. Activities from its date on fall back to the
 * previous entry, or to no thresholds when there is none; nothing is guessed instead.
 */
export function RemoveThresholdEntry(repo: ThresholdHistoryRepository, bus: EventBus) {
	return async (id: ID): Promise<Result<void>> => {
		let entry;
		try {
			entry = await repo.get(id);
		} catch (error) {
			return err(`Cannot read the threshold entry: ${String(error)}`);
		}
		if (!entry) return err('This threshold entry no longer exists.');
		const removed = await repo.remove(id);
		if (!removed.ok) return removed;
		if (!removed.value) return err('This threshold entry no longer exists.');
		bus.emit('ThresholdsChanged', { sport: entry.sport, from: entry.effectiveFrom });
		return ok(undefined);
	};
}
