// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import { goalGrowth } from './goal-growth';

const weeks = (...minutes: (number | null)[]) =>
	minutes.map((m) => ({ minutes: m, longest: null }));
const start = (minutes: number | null) => ({ minutes, longest: null });

it('names the steepest week above the most of the four weeks before it', () => {
	expect(goalGrowth(start(150), weeks(150, 183, 215, 248))).toEqual({
		id: 'goal-growth-fast',
		explanation: 'Grows fast: weekly time up to 22% a week (limit 5%).'
	});
});

it('says nothing at 5% a week, where rounding to whole minutes is not growth', () => {
	expect(goalGrowth(start(150), weeks(158, 166, 175, 184))).toBeNull();
	expect(goalGrowth(start(10), weeks(11, 12))).toBeNull();
});

it('compares the return after an easy week with the weeks before that one', () => {
	expect(goalGrowth(start(200), weeks(210, 150, 215))).toBeNull();
});

it('counts the first week against what the athlete does now', () => {
	expect(goalGrowth(start(100), weeks(200))?.explanation).toContain('100%');
});

it('checks the longest session against its own 10%', () => {
	const longest = (minutes: number) => ({ minutes: 300, longest: minutes });
	expect(goalGrowth(longest(75), [longest(82), longest(90)])).toBeNull();
	expect(goalGrowth(longest(75), [longest(89)])?.explanation).toBe(
		'Grows fast: longest session up to 19% (limit 10%).'
	);
});

it('claims no percentage from nothing or from unknown weeks', () => {
	expect(goalGrowth(start(null), weeks(0, 60))).toBeNull();
	expect(goalGrowth(start(100), weeks(null, null))).toBeNull();
});
