// SPDX-License-Identifier: Apache-2.0
/**
 * @file Lists the workouts on this device.
 */

import type { WorkoutReader } from '../../domain/ports';
import type { PaceSecondsReader } from '../../domain/services/distance';
import { SPORTS, type SportRegistry } from '$lib/shared-kernel/sports';
import { ok, err } from '$lib/shared-kernel/types';
import { describeWorkout } from '../dto';
/** Supply Home and Library with display-ready workouts. Storage failure is not an empty library. */
export const ListWorkouts =
	(repo: WorkoutReader, registry: SportRegistry = SPORTS, readPace?: PaceSecondsReader) =>
	async () => {
		try {
			const pace = readPace ? await readPace() : ok(null);
			if (!pace.ok) return pace;
			return ok((await repo.list()).map((item) => describeWorkout(item, registry, pace.value)));
		} catch (error) {
			return err(`Cannot load workouts: ${error}`);
		}
	};
