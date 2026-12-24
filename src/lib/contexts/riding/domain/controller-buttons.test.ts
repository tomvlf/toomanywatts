// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import {
	CONTROLLER_BUTTON as B,
	controllerAction,
	type ControllerTargets
} from './controller-buttons';

const free: ControllerTargets = { shifting: null, course: false, workout: false };
const shiftingRide: ControllerTargets = {
	shifting: { gear: 11, gearCount: 24 },
	course: false,
	workout: false
};
const course: ControllerTargets = { ...shiftingRide, course: true };
const workout: ControllerTargets = { shifting: null, course: false, workout: true };

describe('controllerAction', () => {
	it('shifts with the shift buttons while shifting runs', () => {
		expect(controllerAction(B.shiftUp, 1, shiftingRide)).toEqual({ kind: 'shift', by: 1 });
		expect(controllerAction(B.shiftDown, 1, shiftingRide)).toEqual({ kind: 'shift', by: -1 });
	});

	it('sets a 1-based gear and clamps it to the table', () => {
		expect(controllerAction(B.gearSet, 1, shiftingRide)).toEqual({ kind: 'gear', index: 0 });
		expect(controllerAction(B.gearSet, 12, shiftingRide)).toEqual({ kind: 'gear', index: 11 });
		expect(controllerAction(B.gearSet, 40, shiftingRide)).toEqual({ kind: 'gear', index: 23 });
	});

	it('changes course difficulty on a course and intensity in a workout', () => {
		expect(controllerAction(B.harder, 1, course)).toEqual({ kind: 'difficulty', by: 1 });
		expect(controllerAction(B.easier, 1, course)).toEqual({ kind: 'difficulty', by: -1 });
		expect(controllerAction(B.harder, 1, workout)).toEqual({ kind: 'intensity', by: 1 });
	});

	it('steers a workout with skip and back, and pauses every ride', () => {
		expect(controllerAction(B.skip, 1, workout)).toEqual({ kind: 'skip' });
		expect(controllerAction(B.back, 1, workout)).toEqual({ kind: 'back' });
		expect(controllerAction(B.pause, 1, workout)).toEqual({ kind: 'pause', paused: true });
		expect(controllerAction(B.resume, 1, workout)).toEqual({ kind: 'pause', paused: false });
		// Pause and resume act on a ride without a workout too.
		expect(controllerAction(B.pause, 1, free)).toEqual({ kind: 'pause', paused: true });
		expect(controllerAction(B.resume, 1, free)).toEqual({ kind: 'pause', paused: false });
	});

	it('says briefly when nothing on the cockpit takes the button', () => {
		expect(controllerAction(B.shiftUp, 1, free)).toEqual({
			kind: 'unavailable',
			notice: 'No gears to shift: virtual shifting is off for this ride.'
		});
		expect(controllerAction(B.harder, 1, free)).toMatchObject({ kind: 'unavailable' });
		expect(controllerAction(B.skip, 1, course)).toMatchObject({ kind: 'unavailable' });
	});

	it('ignores buttons riding does not use', () => {
		expect(controllerAction(0x20, 1, workout)).toBeNull();
		expect(controllerAction(0x10, 128, shiftingRide)).toBeNull();
	});
});
