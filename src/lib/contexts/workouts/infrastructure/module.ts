// SPDX-License-Identifier: Apache-2.0
import type { Container } from '$lib/composition';
import { httpWorkoutLibrary } from './gateways/workout-library.http';
import { workouts } from './repositories/workouts.idb';
/** Wrap the generic store with library seeding before exposing it to the workout use cases. */
export function register(container: Container) {
	container.bindWorkouts(workouts(container.store));
	container.bindWorkoutLibrary(httpWorkoutLibrary());
}
