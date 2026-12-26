// SPDX-License-Identifier: Apache-2.0
/**
 * @file Simple stand-ins for the storage and the library, used by tests.
 */

import { err, memoryReader, ok } from '$lib/shared-kernel/types';
import type { CatalogEntry, Workout } from './model';
import type { WorkoutLibrary, WorkoutRepository } from './ports';

/** Exercise editor-to-library reads against one private, append-only collection in tests. */
export function memoryWorkouts(seed: readonly Workout[] = []): WorkoutRepository {
	const items = [...seed];
	return {
		...memoryReader(items),
		/** Preserve the first row for each ID, including duplicates in the incoming batch. */
		async appendMissing(rows) {
			for (const row of rows) if (!items.some((item) => item.id === row.id)) items.push(row);
		}
	};
}

/** In-memory library; pass `unavailable` to model a failed or offline load. */
export function memoryLibrary(
	entries: readonly CatalogEntry[],
	workouts: readonly Workout[] = [],
	unavailable: string | null = null
): WorkoutLibrary {
	return {
		/** The list of workouts. */
		async index() {
			return unavailable ? err(unavailable) : ok(entries);
		},
		/** One workout. */
		async get(id) {
			if (unavailable) return err(unavailable);
			return ok(workouts.find((workout) => workout.id === id) ?? null);
		}
	};
}
