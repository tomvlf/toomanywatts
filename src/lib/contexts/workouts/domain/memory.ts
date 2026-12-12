// SPDX-License-Identifier: Apache-2.0
import { memoryReader } from '$lib/shared-kernel/types';
import type { Workout } from './model';
import type { WorkoutRepository } from './ports';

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
