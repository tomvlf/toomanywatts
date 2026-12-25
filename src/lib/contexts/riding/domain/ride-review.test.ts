// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import { reviewWorkout, type ReviewSecond } from './ride-review';
import type { RunStep } from './workout-run';

const target = (watts: number | null, percent: number | null = null) => ({
	watts,
	percent,
	pace: null,
	hr: null
});

const step = (seconds: number, watts: number, phase: RunStep['phase'] = 'main'): RunStep => ({
	seconds,
	phase,
	from: target(watts),
	to: target(watts),
	cadence: null
});

/** Seconds of one step, ridden at a steady power against a steady target. */
const rode = (stepIndex: number, seconds: number, power: number, watts: number): ReviewSecond[] =>
	Array.from({ length: seconds }, () => ({ power, target: watts, step: stepIndex }));

describe('reviewWorkout', () => {
	const steps = [
		step(60, 100, 'warmup'),
		step(300, 250),
		step(120, 130),
		step(300, 250),
		step(60, 100, 'cooldown')
	];
	const durations = steps.map((s) => s.seconds);

	it('rows the work intervals in prescription order, with their averages and targets', () => {
		const seconds = [
			...rode(0, 60, 90, 100),
			...rode(1, 300, 240, 250),
			...rode(2, 120, 130, 130),
			...rode(3, 300, 260, 250),
			...rode(4, 60, 90, 100)
		];
		const review = reviewWorkout(seconds, steps, durations);
		expect(review.rows.map((row) => [row.interval, row.seconds, row.average, row.target])).toEqual([
			[1, 300, 240, 250],
			[2, 300, 260, 250]
		]);
		expect(review.rows[0]).toMatchObject({ gap: -10, onTarget: true, cutShort: false });
		expect(review.rows[1]).toMatchObject({ gap: 10, onTarget: true, cutShort: false });
		expect(review.onTarget).toEqual({ count: 2, total: 2 });
	});

	it('leaves out the first 10 s of a long interval, and counts a changed intensity', () => {
		// 30 s at 200 W then 270 s at 260 W against a target raised to 260 W mid-interval.
		const seconds = [
			...rode(1, 30, 200, 250),
			...Array.from({ length: 270 }, () => ({ power: 260, target: 260, step: 1 }))
		];
		const review = reviewWorkout(seconds, [steps[0]!, steps[1]!, steps[2]!], [60, 300, 120]);
		const row = review.rows[0]!;
		// The first 10 s are left out: 20 s at 200 W and 270 s at 260 W.
		expect(row.average).toBeCloseTo((20 * 200 + 270 * 260) / 290, 5);
		expect(row.target).toBeCloseTo((20 * 250 + 270 * 260) / 290, 5);
		expect(row.onTarget).toBe(true);
	});

	it('keeps a short interval whole, and judges it against 8 W at least', () => {
		const seconds = rode(1, 20, 240, 250);
		const review = reviewWorkout(seconds, [steps[0]!, steps[1]!], [60, 300]);
		expect(review.rows[0]).toMatchObject({ seconds: 20, average: 240, onTarget: true });
		// 20 W under a 250 W target is outside 8 W and outside 5%.
		const under = reviewWorkout(rode(1, 20, 230, 250), [steps[0]!, steps[1]!], [60, 300]);
		expect(under.rows[0]).toMatchObject({ gap: -20, onTarget: false });
	});

	it('gives an interval ridden twice two rows, and marks one cut short', () => {
		// Interval 1 ridden, then the easy step, then interval 1 again; interval 2 never ridden.
		const seconds = [
			...rode(1, 100, 240, 250),
			...rode(2, 120, 130, 130),
			...rode(1, 300, 250, 250)
		];
		const review = reviewWorkout(seconds, steps, durations);
		expect(review.rows.map((row) => [row.interval, row.seconds, row.cutShort])).toEqual([
			[1, 100, true],
			[1, 300, false],
			[2, 0, false]
		]);
	});

	it('counts an interval without a single second as skipped, and one cut short as unfinished', () => {
		// Interval 1 skipped at once, interval 2 ridden only halfway.
		const seconds = [...rode(2, 120, 130, 130), ...rode(3, 150, 250, 250)];
		const review = reviewWorkout(seconds, steps, durations);
		expect(review.rows.map((row) => [row.interval, row.seconds, row.cutShort])).toEqual([
			[1, 0, false],
			[2, 150, true]
		]);
		expect(review.rows[0]).toMatchObject({ average: null, onTarget: null });
		// Both count among the intervals asked for; neither was ridden to its end on target.
		expect(review.onTarget).toEqual({ count: 0, total: 2 });
	});

	it('does not call an interval cut short for a missed second', () => {
		const review = reviewWorkout(rode(1, 299, 250, 250), steps.slice(0, 2), durations);
		expect(review.rows[0]).toMatchObject({ cutShort: false, onTarget: true });
		expect(review.onTarget).toEqual({ count: 1, total: 1 });
	});

	it('never fills a missing reading with zero, and reports no target without watts', () => {
		const seconds = Array.from({ length: 300 }, () => ({ power: null, target: null, step: 1 }));
		const review = reviewWorkout(seconds, [steps[0]!, steps[1]!], [60, 300]);
		expect(review.rows[0]).toMatchObject({
			average: null,
			target: null,
			gap: null,
			onTarget: null
		});
		expect(review.onTarget).toBeNull();
	});
});
