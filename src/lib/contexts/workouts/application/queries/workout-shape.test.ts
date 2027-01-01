// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import type { WorkoutProfileDto } from './workout-profile';
import { shapeOf } from './workout-shape';

type Segment = WorkoutProfileDto['segments'][number];
const none = { watts: null, percent: null, pace: null, hr: null };
const step = (start: number, end: number, over: Partial<Segment>) =>
	({
		start,
		end,
		from: none,
		to: none,
		fromValue: null,
		toValue: null,
		zone: null,
		...over
	}) as Segment;

it('keeps the % of threshold and the zone of each step', () => {
	const at = { ...none, percent: 90 };
	expect(
		shapeOf({ axis: 'percent', segments: [step(0, 60, { from: at, to: at, zone: 3 })] })
	).toEqual([{ seconds: 60, from: 90, to: 90, zone: 3 }]);
});

it('draws watts and paces relative to the hardest step', () => {
	const value = (v: number) => ({ fromValue: v, toValue: v });
	expect(
		shapeOf({ axis: 'watts', segments: [step(0, 60, value(100)), step(60, 90, value(200))] }).map(
			({ from }) => from
		)
	).toEqual([50, 100]);
	// A faster pace is a smaller number.
	expect(
		shapeOf({ axis: 'pace', segments: [step(0, 60, value(300)), step(60, 90, value(240))] }).map(
			({ from }) => from
		)
	).toEqual([80, 100]);
});

it('lays a step without a target at the floor, never at a guess', () => {
	expect(shapeOf({ axis: 'percent', segments: [step(0, 60, {})] })).toEqual([
		{ seconds: 60, from: 27, to: 27, zone: null }
	]);
});

it('keeps swim distances and rest on the blocks that Home draws', () => {
	expect(
		shapeOf({
			axis: 'percent',
			segments: [step(0, 500, { metres: 400 }), step(500, 560, { rest: true })]
		})
	).toEqual([
		{ seconds: 500, from: 27, to: 27, zone: null, metres: 400 },
		{ seconds: 60, from: 27, to: 27, zone: null, rest: true }
	]);
});
