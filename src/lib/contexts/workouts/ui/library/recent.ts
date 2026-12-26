// SPDX-License-Identifier: Apache-2.0
/**
 * @file Finds the workouts the athlete rode lately.
 */

import { application } from '$lib/composition';
import type { SportId } from '$lib/shared-kernel/sports';
import type { LibraryWorkoutDto } from '../../application/dto';
import { when } from './when';

/** A workout, and when it was ridden, in words. */
export type RecentWorkout = Readonly<{ item: LibraryWorkoutDto; when: string }>;

/** The workouts of this sport ridden lately; a calendar copy shows as the workout it came from. */
export async function readRecent(
	items: readonly LibraryWorkoutDto[],
	copies: ReadonlyMap<string, string>,
	sport: SportId
): Promise<readonly RecentWorkout[]> {
	const recent = await (await application()).readRecentWorkouts(5);
	if (!recent.ok) return [];
	return recent.value.flatMap(({ workoutId, recordedAt }) => {
		const id = copies.get(workoutId) ?? workoutId;
		const item = items.find((candidate) => candidate.id === id);
		return item?.sport === sport ? [{ item, when: when(recordedAt) }] : [];
	});
}
