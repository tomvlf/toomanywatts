// SPDX-License-Identifier: Apache-2.0
/**
 * @file Tells the app that this part exists.
 */

import type { Container } from '$lib/composition';
import type { WorkoutLibrary, WorkoutRepository } from '../domain/ports';
import { httpWorkoutLibrary } from './gateways/workout-library.http';
import { workouts } from './repositories/workouts.idb';

/** The wired storage captured at registration, for the context's own page-facing queries. */
let runtime: { reader: WorkoutRepository; library: WorkoutLibrary } | undefined;

/** Wrap the generic store with library seeding before exposing it to the workout use cases. */
export function register(container: Container) {
	const repo = workouts(container.store);
	container.bindWorkouts(repo);
	const library = httpWorkoutLibrary();
	container.bindWorkoutLibrary(library);
	runtime = { reader: repo, library };
}

/**
 * The bound storage, or undefined before composition has registered this context. Page-facing
 * queries fail closed with an honest error instead of pretending there is no data.
 */
export const workoutsRuntime = () => runtime;
