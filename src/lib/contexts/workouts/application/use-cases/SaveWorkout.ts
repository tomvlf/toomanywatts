// SPDX-License-Identifier: Apache-2.0
/**
 * @file Stores a new workout from the editor.
 */

import type { EventBus } from '$lib/shared-kernel/events';
import { getSport, SPORTS, type SportRegistry } from '$lib/shared-kernel/sports';
import { err, ok, type Result } from '$lib/shared-kernel/types';
import '../../domain/events';
import type { WorkoutRepository } from '../../domain/ports';
import { validateStep } from '../../domain/services/targets';
import type { PaceSecondsReader } from '../../domain/services/distance';
import { describeWorkout, type Workout, type WorkoutDto } from '../dto';

/**
 * Create, never overwrite, a library entry. Validate every step before touching storage
 * and publish only once the append has been verified against the submitted workout.
 */
export const SaveWorkout =
	(
		repo: WorkoutRepository,
		bus: EventBus,
		registry: SportRegistry = SPORTS,
		readPace?: PaceSecondsReader
	) =>
	async (workout: Workout): Promise<Result<WorkoutDto>> => {
		const sport = getSport(workout.sport, registry);
		if (!sport.ok) return sport;
		if (!workout.id.trim() || !workout.name.trim()) return err('Enter a workout name and ID.');
		if (!workout.steps.length) return err('Add at least one step.');
		for (const [index, step] of workout.steps.entries()) {
			const checked = validateStep(step, sport.value);
			if (!checked.ok) return err(`Step ${index + 1}: ${checked.error}`);
		}
		try {
			const pace = readPace ? await readPace() : ok(null);
			if (!pace.ok) return pace;
			if (await repo.get(workout.id)) return err('This workout ID already exists.');
			await repo.appendMissing([workout]);
			// Another tab can win the append; never report its workout as our own.
			const saved = await repo.get(workout.id);
			if (!saved || JSON.stringify(saved) !== JSON.stringify(workout))
				return err('Workout was not saved. Try again with a new ID.');
			bus.emit('WorkoutAdded', { id: saved.id });
			return ok(describeWorkout(saved, registry, pace.value));
		} catch (error) {
			return err(`Cannot save workout: ${error}`);
		}
	};
