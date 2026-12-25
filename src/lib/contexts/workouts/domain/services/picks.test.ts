// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import {
	lengthCounts,
	pickWorkouts,
	popularWorkouts,
	sliderMinutes,
	type PickableItem
} from './picks';

let order = 0;
const item = (values: Partial<PickableItem> = {}): PickableItem => ({
	id: `w${++order}`,
	name: `Workout ${order}`,
	minutes: 60,
	load: null,
	emphasis: 'threshold',
	shape: 'steady',
	effortSeconds: 3600,
	efforts: 1,
	outline: '3600@95',
	order,
	own: false,
	...values
});

describe('pickWorkouts', () => {
	it('offers only the efforts that belong to the feel', () => {
		const items = (['recovery', 'tempo', 'sweetspot', 'vo2', 'anaerobic', null] as const).map(
			(emphasis) => item({ emphasis })
		);
		const kinds = (['easy', 'medium', 'hard', 'all-out'] as const).map((feel) =>
			pickWorkouts(items, feel, 60).map(({ emphasis }) => emphasis)
		);
		expect(kinds).toEqual([['recovery'], ['tempo'], ['sweetspot', 'vo2'], ['anaerobic']]);
	});

	it('alternates between the efforts of a feel', () => {
		const items = [
			...Array.from({ length: 3 }, () => item({ emphasis: 'threshold' })),
			...Array.from({ length: 2 }, () => item({ emphasis: 'vo2' }))
		];
		expect(pickWorkouts(items, 'hard', 60).map(({ emphasis }) => emphasis)).toEqual([
			'threshold',
			'vo2',
			'threshold',
			'vo2',
			'threshold'
		]);
	});

	it('looks further from the asked time only until there are three', () => {
		const near = [58, 60, 62].map((minutes) => item({ minutes }));
		const far = item({ minutes: 90 });
		expect(pickWorkouts([...near, far], 'hard', 60)).not.toContain(far);
		expect(pickWorkouts([near[0]!, far], 'hard', 60)).toEqual([near[0], far]);
	});

	it('includes everything longer at the end of the slider', () => {
		const long = [200, 240, 300].map((minutes) => item({ minutes }));
		expect(pickWorkouts(long, 'hard', 180)).toHaveLength(3);
	});

	it('shows a name once and never more than 13', () => {
		expect(pickWorkouts([item({ name: 'Same' }), item({ name: 'Same' })], 'hard', 60)).toHaveLength(
			1
		);
		expect(
			pickWorkouts(
				Array.from({ length: 20 }, () => item()),
				'hard',
				60
			)
		).toHaveLength(13);
	});

	it('puts plain workouts before fussy ones', () => {
		const plain = item();
		const fussy = [
			item({ shape: 'mixed' }),
			item({ shape: 'long', effortSeconds: 610, efforts: 1 }),
			item({ shape: 'short', effortSeconds: 60, efforts: 12 }),
			item({ shape: 'burst', effortSeconds: 10, efforts: 5 }),
			item({ shape: null, effortSeconds: null, efforts: null, outline: '9'.repeat(80) })
		];
		expect(pickWorkouts([...fussy, plain], 'hard', 60)[0]).toBe(plain);
	});
});

it('suggests eight of about an hour, each effort in turn, never your own', () => {
	const plain = [40, 65].flatMap((minutes) =>
		(['threshold', 'endurance', 'vo2'] as const).flatMap((emphasis) => [
			item({ minutes, emphasis }),
			item({ minutes, emphasis })
		])
	);
	const popular = popularWorkouts([
		item({ own: true, emphasis: null }),
		item({ minutes: 39 }),
		item({ minutes: 66 }),
		...plain
	]);
	expect(popular).toHaveLength(8);
	expect(popular.slice(0, 3).map(({ emphasis }) => emphasis)).toEqual([
		'endurance',
		'threshold',
		'vo2'
	]);
	expect(popular.every((workout) => plain.includes(workout))).toBe(true);
});

it('counts workouts per five minutes, with the ends holding everything beyond them', () => {
	const counts = lengthCounts(
		[10, 20, 62, 180, 300].map((minutes) => item({ minutes })).concat(item({ emphasis: 'tempo' })),
		'hard'
	);
	expect(counts).toHaveLength(33);
	expect([counts[0], counts[8], counts[32]]).toEqual([2, 1, 2]);
	expect(counts.reduce((sum, count) => sum + count, 0)).toBe(5);
});

it('rounds any length to a step of the slider', () => {
	expect([62, 63, 75, 5, 240].map(sliderMinutes)).toEqual([60, 65, 75, 20, 180]);
});
