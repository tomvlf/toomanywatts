import type { Workout } from '../domain/model';
export type { Workout };
export type WorkoutDto = Workout & { readonly minutes: number };
export const describeWorkout = (workout: Workout): WorkoutDto => ({
	...workout,
	minutes: workout.steps.reduce((sum, step) => sum + step.minutes, 0)
});
