// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import type { WorkoutCatalogItemDto } from '../dto';
import { nearestWorkouts, NEAREST_LIMIT } from './nearest-workouts';

const item = (
	id: string,
	minutes: number,
	over: Partial<WorkoutCatalogItemDto> = {}
): WorkoutCatalogItemDto => ({
	id,
	sport: 'ride',
	title: id,
	minutes,
	trainingIntensity: 'easy',
	estimatedTss: 40,
	loadMethod: 'powerTSS',
	difficulty: null,
	emphasis: 'endurance',
	source: 'library',
	surface: null,
	terrain: null,
	elevationM: null,
	scalableMinutes: null,
	...over
});

it('lists the workouts closest in length with the asked effort', () => {
	const items = [
		item('a', 90),
		item('b', 45),
		item('c', 50, { emphasis: 'sweetspot', trainingIntensity: 'hard' }),
		item('d', 60),
		item('unknown', 48, { trainingIntensity: null })
	];
	const ids = (wish: Parameters<typeof nearestWorkouts>[1]) =>
		nearestWorkouts(items, wish).map((found) => found.workoutId);
	expect(ids({ minutes: 50 })).toEqual(['c', 'b', 'd', 'a']);
	expect(ids({ minutes: 50, effort: 'easy' })).toEqual(['b', 'd', 'a']);
	expect(ids({ effort: 'hard' })).toEqual(['c']);
	expect(nearestWorkouts(items, { effort: 'hard' })[0]).toEqual({
		workoutId: 'c',
		title: 'c',
		minutes: 50,
		effort: 'hard',
		load: 40
	});
});

it('stays short and shows one title once per length', () => {
	const many = Array.from({ length: 50 }, (_, index) => item(`w${index}`, 30 + index));
	expect(nearestWorkouts(many, { minutes: 60 })).toHaveLength(NEAREST_LIMIT);
	const twins = [item('x', 60, { title: 'Same' }), item('y', 60, { title: 'Same' })];
	expect(nearestWorkouts(twins, {}).map((found) => found.workoutId)).toEqual(['x']);
});
