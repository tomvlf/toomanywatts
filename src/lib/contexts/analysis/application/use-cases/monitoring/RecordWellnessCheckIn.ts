// SPDX-License-Identifier: Apache-2.0
/**
 * @file Saves how the athlete feels today.
 */

import { err, ok, type ClockPort, type Result } from '$lib/shared-kernel/types';
import type { EventBus } from '$lib/shared-kernel/events';
import type { WellnessCheckIn } from '../../../domain/model';
import type { WellnessRepository } from '../../../domain/ports';
import { localDay } from '../../queries/activity-calendar';

/** The four daily wellness answers on the Hooper 1 to 7 scale; null when left blank. */
export type WellnessAnswers = Readonly<{
	/** How badly they slept. */
	sleep: number | null;
	/** How tired they are. */
	fatigue: number | null;
	/** How much stress they have. */
	stress: number | null;
	/** How sore their muscles are. */
	soreness: number | null;
}>;

/** The four questions. */
const items = ['sleep', 'fatigue', 'stress', 'soreness'] as const;

/**
 * Save today's Hooper check-in (1 = very good, 7 = very bad) under the athlete's
 * local date, the day the coach's checks read it on.
 * Skipped items stay null; at least one answer is required so an empty form
 * never looks like a completed check-in.
 */
export function RecordWellnessCheckIn(repo: WellnessRepository, clock: ClockPort, bus: EventBus) {
	return async (answers: WellnessAnswers): Promise<Result<WellnessCheckIn>> => {
		for (const item of items) {
			const value = answers[item];
			if (value !== null && !(Number.isInteger(value) && value >= 1 && value <= 7))
				return err(`${item[0].toUpperCase()}${item.slice(1)} must be a whole number from 1 to 7.`);
		}
		if (items.every((item) => answers[item] === null))
			return err('Answer at least one wellness question.');
		const at = clock.now();
		if (!Number.isFinite(at)) return err('The clock returned an invalid time.');
		const checkIn: WellnessCheckIn = {
			id: localDay(at),
			at,
			sleep: answers.sleep,
			fatigue: answers.fatigue,
			stress: answers.stress,
			soreness: answers.soreness
		};
		const saved = await repo.save(checkIn);
		if (!saved.ok) return saved;
		bus.emit('WellnessCheckedIn', { id: checkIn.id, at });
		return ok(checkIn);
	};
}
