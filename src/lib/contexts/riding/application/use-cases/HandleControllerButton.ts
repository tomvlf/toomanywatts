// SPDX-License-Identifier: Apache-2.0
/**
 * @file Decides what a button on the handlebars does.
 */

import { err, ok, type Result } from '$lib/shared-kernel/types';
import { controllerAction } from '../../domain/controller-buttons';
import type { CourseController } from './RideCourse';
import type { ShiftingController } from './RideShifting';
import type { WorkoutController } from './RunWorkout';

/** The vibration that answers a press: one buzz when it was applied, an error pattern otherwise. */
export type PressFeedback = 'single' | 'error';

/**
 * What runs on the cockpit now, each part optional; a controller press acts only on what is
 * there. `pause` stops and restarts the whole ride, so every ride has one.
 */
export type RunningRide = Readonly<{
	/** The virtual gears, when they are used. */
	shifting?: ShiftingController;
	/** The road being followed, when there is one. */
	course?: CourseController;
	/** The workout being ridden, when there is one. */
	workout?: WorkoutController;
	/** Pauses the ride, or continues it. */
	pause: (paused: boolean) => Result<void>;
}>;

/**
 * Apply one controller press to what runs on the cockpit (decision D6). Ok with the feedback to
 * play when it acted; ok(null) for a button riding ignores; an error with a short notice when
 * nothing takes the button or the ride refused it.
 */
export function HandleControllerButton(ride: RunningRide) {
	return (button: number, value: number): Result<PressFeedback | null> => {
		const shifting = ride.shifting?.snapshot();
		const action = controllerAction(button, value, {
			shifting: shifting ? { gear: shifting.gear, gearCount: shifting.gearCount } : null,
			course: !!ride.course,
			workout: !!ride.workout
		});
		if (action === null) return ok(null);
		/** Answers a press with one buzz, or with the error. */
		const done = (result: Result<void>): Result<PressFeedback> =>
			result.ok ? ok('single') : result;
		switch (action.kind) {
			case 'unavailable':
				return err(action.notice);
			case 'shift': {
				ride.shifting!.shift(action.by);
				return ride.shifting!.snapshot().limited
					? err(action.by > 0 ? 'Highest gear already.' : 'Lowest gear already.')
					: ok('single');
			}
			case 'gear':
				return done(ride.shifting!.setGear(action.index));
			case 'difficulty':
				return done(action.by > 0 ? ride.course!.harder() : ride.course!.easier());
			case 'intensity':
				return done(ride.workout!.bias(action.by));
			case 'skip':
				return done(ride.workout!.skip());
			case 'back':
				return done(ride.workout!.back());
			case 'pause':
				return done(ride.pause(action.paused));
		}
	};
}
