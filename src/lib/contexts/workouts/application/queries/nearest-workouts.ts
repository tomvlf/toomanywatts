// SPDX-License-Identifier: Apache-2.0
/**
 * @file Finds workouts of about the asked length and effort.
 */

import { effortOf, type Effort } from '$lib/shared-kernel/effort';
import type { WorkoutCatalogItemDto } from '../dto';

/** What is asked for; without an effort every kind counts, without minutes any length does. */
export type NearestWish = Readonly<{ minutes?: number; effort?: Effort }>;

/** The few facts needed to choose between workouts. */
export type NearestWorkout = Readonly<{
	/** The unique name of the workout. */
	workoutId: string;
	/** The name on screen. */
	title: string;
	/** How long it takes, in minutes. */
	minutes: number;
	/** How hard it is; null when unknown. */
	effort: Effort | null;
	/** The training load; null when unknown. */
	load: number | null;
}>;

/** How many workouts one answer lists. */
export const NEAREST_LIMIT = 12;

/**
 * The workouts closest in length to what is asked for. The library holds thousands, far too many
 * to send to a language model. Workouts without a known intensity cannot be planned, so they are
 * left out, and one title appears once per length.
 */
export function nearestWorkouts(
	items: readonly WorkoutCatalogItemDto[],
	wish: NearestWish,
	limit = NEAREST_LIMIT
): readonly NearestWorkout[] {
	const seen = new Set<string>();
	/** How many minutes a workout differs from the wished length. */
	const away = (minutes: number) =>
		wish.minutes === undefined ? 0 : Math.abs(minutes - wish.minutes);
	return items
		.flatMap((item): NearestWorkout[] => {
			const effort = item.emphasis && effortOf(item.emphasis);
			if (
				item.trainingIntensity === null ||
				item.minutes === null ||
				(wish.effort && effort !== wish.effort)
			)
				return [];
			return [
				{
					workoutId: item.id,
					title: item.title,
					minutes: item.minutes,
					effort,
					load: item.estimatedTss
				}
			];
		})
		.sort(
			(a, b) =>
				away(a.minutes) - away(b.minutes) ||
				a.minutes - b.minutes ||
				(a.workoutId < b.workoutId ? -1 : a.workoutId > b.workoutId ? 1 : 0)
		)
		.filter((item) => {
			const key = `${item.title}\n${item.minutes}`;
			if (seen.has(key)) return false;
			seen.add(key);
			return true;
		})
		.slice(0, limit);
}
