// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import { SPORTS } from '$lib/shared-kernel/sports';
import type { SwfWorkout, Workout } from '../../domain/model';
import { sampleSwfProfile, sampleWorkoutProfile } from '../../domain/services/profile';
import type { WorkoutProfileDto } from '../../application/queries/workout-profile';
import { formatDuration, tileGeometry } from './tile';

/** A stored ride exactly as it lives in the repository: three relative blocks. */
const fixture: Workout = {
	id: 'fixture',
	name: 'Cadence ladder',
	sport: 'ride',
	steps: [
		{ minutes: 5, percent: 50 },
		{ minutes: 5, percent: 75 },
		{ minutes: 5, percent: 45 }
	]
};

const profile = (workout: Workout) => {
	const sampled = sampleWorkoutProfile(workout, SPORTS.ride);
	if (!sampled.ok) throw Error(sampled.error);
	return {
		id: workout.id,
		sport: workout.sport,
		sportLabel: 'Ride',
		...sampled.value
	} as WorkoutProfileDto;
};

const close = (a: number, b: number) => expect(a).toBeCloseTo(b, 6);

it('maps each fixture step to a block: width by duration, height by intensity', () => {
	const blocks = tileGeometry(profile(fixture), 120, 40);
	expect(blocks).toHaveLength(3);
	// The axis headroom is 151% * 1.15, so 50% fills 50/173.65 of the tile's height.
	const intensity50 = 50 / (151 * 1.15);
	const [x0, y0] = blocks[0]!.points[0]!;
	close(x0, 0);
	close(y0, 40);
	close(blocks[0]!.points[1]![1], 40 * (1 - intensity50));
	// Equal endpoints: the four corners form a rectangle, one third of the width each.
	close(blocks[0]!.points[2]![0], 40);
	close(blocks[0]!.points[1]![1], blocks[0]!.points[2]![1]);
	// The second block starts where the first ends and stands taller at 75%.
	close(blocks[1]!.points[1]![0], 40);
	expect(blocks[1]!.points[1]![1]).toBeLessThan(blocks[0]!.points[1]![1]);
	// Zones come straight from the calibrated floors: 50% is Z1, 75% is Z2.
	expect(blocks.map((block) => block.zone)).toEqual([1, 2, 1]);
	expect(blocks.every((block) => block.seconds === 300)).toBe(true);
});

it('draws ramps as trapezoids with the sloped edge between the endpoints', () => {
	const ramp: SwfWorkout = {
		title: 'Ramp',
		sport: 'cycling',
		content: [
			{
				type: 'section',
				phase: 'warmup',
				content: [
					{
						type: 'step',
						volume: { type: 'constant', quantity: 'duration', value: 600 },
						intensity: {
							type: 'ramp',
							quantity: 'power',
							start: { percent: 50, of: 'ftp' },
							end: { percent: 70, of: 'ftp' }
						}
					}
				]
			},
			{
				type: 'step',
				volume: { type: 'constant', quantity: 'duration', value: 300 },
				intensity: { type: 'constant', quantity: 'power', value: { percent: 100, of: 'ftp' } }
			}
		]
	};
	const sampled = sampleSwfProfile(ramp);
	if (!sampled.ok) throw Error(sampled.error);
	const dto = {
		id: 'ramp',
		sport: 'ride',
		sportLabel: 'Ride',
		...sampled.value
	} as WorkoutProfileDto;
	const blocks = tileGeometry(dto, 120, 40);
	expect(blocks).toHaveLength(2);
	// The ramp's top edge rises from its left to its right corner.
	expect(blocks[0]!.points[1]![1]).toBeGreaterThan(blocks[0]!.points[2]![1]);
	expect(blocks[0]!.phase).toBe('warmup');
	expect(blocks[1]!.phase).toBe('main');
});

it('inverts the pace axis so faster paces stand taller and keeps unprescribed time flat', () => {
	const run: Workout = {
		id: 'run',
		name: 'Run',
		sport: 'run',
		steps: [
			{ minutes: 10, target: { kind: 'pace', min: 240, max: 300 } },
			{ minutes: 5, percent: 85 }
		]
	};
	const sampled = sampleWorkoutProfile(run, SPORTS.run);
	if (!sampled.ok) throw Error(sampled.error);
	const dto = { id: 'run', sport: 'run', sportLabel: 'Run', ...sampled.value } as WorkoutProfileDto;
	const blocks = tileGeometry(dto, 120, 40);
	// The pace block: 4:30-5:00 midpoint 270 s/km, well above the middle of the inverted axis.
	expect(blocks[0]!.points[1]![1]).toBeLessThan(20);
	// The percent block cannot be expressed on the pace axis: real width, no invented target.
	expect(blocks[1]!.points[1]![1]).toBe(40);
	expect(blocks[1]!.points[2]![1]).toBe(40);
	close(blocks[1]!.points[1]![0], 80);
});

it('formats whole durations without inventing precision', () => {
	expect(formatDuration(600)).toBe('10 min');
	expect(formatDuration(60)).toBe('1 min');
	expect(formatDuration(3600)).toBe('1 h');
	expect(formatDuration(8100)).toBe('2 h 15 min');
});
