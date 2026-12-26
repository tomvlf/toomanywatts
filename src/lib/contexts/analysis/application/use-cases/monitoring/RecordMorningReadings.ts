// SPDX-License-Identifier: Apache-2.0
/**
 * @file Saves what a watch measured at night.
 */

import { err, ok, type ClockPort, type Result } from '$lib/shared-kernel/types';
import type { EventBus } from '$lib/shared-kernel/events';
import { cleanMorningReading, sameReading, type MorningReading } from '../../../domain/morning';
import type { MorningReadingRepository } from '../../../domain/ports';
import '../../../domain/events';

/** One day's overnight values as a connected service reported them, before range checks. */
export type MorningReadingInput = Omit<MorningReading, 'at'>;

/**
 * Store overnight readings per local day. Out-of-range values become null, a day with
 * nothing in range is skipped, and a day whose values did not change is not rewritten.
 * Changed days are written in one batch; MorningReadingsRecorded names them. Returns the
 * days written.
 */
export function RecordMorningReadings(
	repo: MorningReadingRepository,
	clock: ClockPort,
	bus: EventBus
) {
	return async (inputs: readonly MorningReadingInput[]): Promise<Result<string[]>> => {
		const at = clock.now();
		if (!Number.isFinite(at)) return err('The clock returned an invalid time.');
		let stored: MorningReading[];
		try {
			stored = await repo.list();
		} catch (error) {
			return err(`Cannot read your morning readings: ${String(error)}`);
		}
		const byDay = new Map(stored.map((reading) => [reading.id, reading]));
		const changed = new Map<string, MorningReading>();
		for (const input of inputs) {
			const reading = cleanMorningReading(input, at);
			if (!reading) continue;
			const before = byDay.get(reading.id);
			if (before && sameReading(before, reading)) continue;
			changed.set(reading.id, reading);
		}
		if (!changed.size) return ok([]);
		const saved = await repo.saveAll([...changed.values()]);
		if (!saved.ok) return saved;
		const days = [...changed.keys()].sort();
		bus.emit('MorningReadingsRecorded', { days, at });
		return ok(days);
	};
}
