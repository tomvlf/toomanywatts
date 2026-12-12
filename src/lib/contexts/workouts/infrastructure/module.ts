import type { Container } from '$lib/composition';
import { workouts } from './repositories/workouts.idb';
export function register(container: Container) {
	container.bindWorkouts(workouts(container.store));
}
