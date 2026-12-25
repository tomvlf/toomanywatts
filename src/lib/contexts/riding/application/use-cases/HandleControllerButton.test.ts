// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import { err, ok } from '$lib/shared-kernel/types';
import { CONTROLLER_BUTTON as B } from '../../domain/controller-buttons';
import type { CourseProfile } from '../../domain/course-ride';
import { HandleControllerButton } from './HandleControllerButton';
import { RideCourse } from './RideCourse';
import { RideShifting } from './RideShifting';
import type { WorkoutController } from './RunWorkout';

const clock = { now: () => 0 };
const shifting = () => {
	const run = RideShifting({
		massKg: 80,
		clock,
		send: async () => ok(undefined),
		notify: () => {}
	});
	if (!run.ok) throw new Error(run.error);
	return run.value;
};
const profile: CourseProfile = {
	source: { kind: 'route', id: 'r1' },
	name: 'Loop',
	lengthM: 100,
	points: Array.from({ length: 11 }, (_, i) => ({ d: i * 10, alt: i, grade: 3 }))
};
/** The session's pause port, recording what it was asked. */
const pauses = (calls: string[]) => (paused: boolean) => (
	calls.push(`pause ${paused}`),
	ok(undefined)
);

it('shifts and sets gears, with one buzz per accepted press', () => {
	const gears = shifting();
	const press = HandleControllerButton({ shifting: gears, pause: pauses([]) });
	expect(press(B.shiftUp, 1)).toEqual(ok('single'));
	expect(gears.snapshot().label).toBe('13/24');
	expect(press(B.gearSet, 1)).toEqual(ok('single'));
	expect(gears.snapshot().label).toBe('1/24');
	expect(press(B.shiftDown, 1)).toEqual(err('Lowest gear already.'));
});

it('changes course difficulty', () => {
	const course = RideCourse(
		profile,
		clock,
		async () => ok(undefined),
		() => {}
	);
	if (!course.ok) throw new Error(course.error);
	const press = HandleControllerButton({ course: course.value, pause: pauses([]) });
	expect(press(B.harder, 1)).toEqual(ok('single'));
	expect(course.value.snapshot().difficulty).toBe(60);
});

it('steers a workout and reports its refusals', () => {
	const calls: string[] = [];
	const workout = {
		skip: () => (calls.push('skip'), ok(undefined)),
		back: () => (calls.push('back'), err('Already at the first step.')),
		bias: (d: number) => (calls.push(`bias ${d}`), ok(undefined))
	} as unknown as WorkoutController;
	const press = HandleControllerButton({ workout, pause: pauses(calls) });
	expect(press(B.skip, 1)).toEqual(ok('single'));
	expect(press(B.back, 1)).toEqual(err('Already at the first step.'));
	expect(press(B.easier, 1)).toEqual(ok('single'));
	expect(calls).toEqual(['skip', 'back', 'bias -1']);
});

it('pauses and resumes every ride through the session, workout or not', () => {
	const calls: string[] = [];
	const press = HandleControllerButton({ pause: pauses(calls) });
	expect(press(B.pause, 1)).toEqual(ok('single'));
	expect(press(B.resume, 1)).toEqual(ok('single'));
	expect(calls).toEqual(['pause true', 'pause false']);
	// A refused pause is reported, not buzzed as applied.
	const refused = HandleControllerButton({ pause: () => err('Cannot pause GPS.') });
	expect(refused(B.pause, 1)).toEqual(err('Cannot pause GPS.'));
});

it('gives a short notice when nothing takes the button, and ignores unknown buttons', () => {
	const press = HandleControllerButton({ pause: pauses([]) });
	expect(press(B.shiftUp, 1)).toEqual(
		err('No gears to shift: virtual shifting is off for this ride.')
	);
	expect(press(B.skip, 1)).toEqual(err('That button works during a workout.'));
	expect(press(0x20, 1)).toEqual(ok(null));
});
