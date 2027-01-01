// SPDX-License-Identifier: Apache-2.0
/**
 * @file Finds the workouts the athlete rode lately.
 */

import { uniqueBy } from '$lib/shared-kernel/arrays';
import { application } from '$lib/composition';
import type { SportId } from '$lib/shared-kernel/sports';
import type { LibraryWorkoutDto } from '../../application/dto';
import { when } from './when';

/** How many workouts the list shows. */
const SHOWN = 5;
/** Rides to look at: copies of one workout and rides of another sport leave fewer. */
const READ = 25;

/** A workout, and when it was ridden, in words. */
export type RecentWorkout = Readonly<{ item: LibraryWorkoutDto; when: string }>;

/**
 * The workouts of this sport ridden lately, each once; a calendar copy shows as the workout it came
 * from.
 */
export async function readRecent(
	items: readonly LibraryWorkoutDto[],
	copies: ReadonlyMap<string, string>,
	sport: SportId
): Promise<readonly RecentWorkout[]> {
	const recent = await (await application()).readRecentWorkouts(READ);
	if (!recent.ok) return [];
	const rows = recent.value.flatMap(({ workoutId, recordedAt }) => {
		const id = copies.get(workoutId) ?? workoutId;
		const item = items.find((candidate) => candidate.id === id);
		return item?.sport === sport ? [{ item, when: when(recordedAt) }] : [];
	});
	return uniqueBy(rows, ({ item }) => item.id).slice(0, SHOWN);
}
