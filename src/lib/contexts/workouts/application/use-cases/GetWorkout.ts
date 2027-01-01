// SPDX-License-Identifier: Apache-2.0
/**
 * @file Opens one workout.
 */

import type { WorkoutLibrary, WorkoutRepository } from '../../domain/ports';
import { SPORTS, type SportRegistry } from '$lib/shared-kernel/sports';
import { ok, err, type ID } from '$lib/shared-kernel/types';
import type { Workout } from '../../domain/model';
import type { PaceSecondsReader } from '../../domain/services/distance';
import { describeWorkout } from '../dto';
/**
 * Reopen a stable ID, distinguishing an absent workout from a read failure. A library workout
 * that is not yet on this device is loaded and saved locally once, so it opens offline later.
 * It carries the title the library gives it, as every list does; the name in its file stays only
 * when the library cannot be read.
 */
export const GetWorkout =
	(
		repo: WorkoutRepository,
		registry: SportRegistry = SPORTS,
		library?: WorkoutLibrary,
		readPace?: PaceSecondsReader
	) =>
	async (id: ID) => {
		/** Gives a workout from the library the title that the library page shows. */
		const titled = async (workout: Workout) => {
			const index = library && id.startsWith('library:') ? await library.index() : null;
			const title = index?.ok ? index.value.find((entry) => entry.id === id)?.title : null;
			const pace = readPace ? await readPace() : ok(null);
			if (!pace.ok) return pace;
			return ok(
				describeWorkout(title ? { ...workout, name: title } : workout, registry, pace.value)
			);
		};
		try {
			const local = await repo.get(id);
			if (local) return await titled(local);
			if (!library || !id.startsWith('library:')) return err('Workout not found.');
			const loaded = await library.get(id);
			if (!loaded.ok) return err(`Cannot open library workout: ${loaded.error}`);
			if (!loaded.value) return err('Workout not found.');
			await repo.appendMissing([loaded.value]);
			return await titled(loaded.value);
		} catch (error) {
			return err(`Cannot open workout: ${error}`);
		}
	};
