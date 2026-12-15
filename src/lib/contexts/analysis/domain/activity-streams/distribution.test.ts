// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import { distribution, MAX_BINS } from './distribution';
import type { Observation } from '../model';

const sample = (second: number, power: number | null, hr: number | null): Observation => ({
	at: second * 1000,
	power,
	hr,
	cadence: null,
	speedMps: null,
	grade: null
});

it('counts each second once into 25 W bins, with heart rate per half', () => {
	const samples = [
		sample(0, 10, 100),
		sample(0.5, 300, 200), // less than a second after the one before: skipped
		sample(1, 30, 110),
		sample(2, 30, null),
		sample(3, null, 150), // no power: not in the histogram
		sample(4, 60, 140),
		sample(5, 30, 130)
	];
	const result = distribution(samples)!;
	expect(result.width).toBe(25);
	expect(result.bins.map((bin) => [bin.from, bin.to, bin.seconds])).toEqual([
		[0, 25, 1],
		[25, 50, 3],
		[50, 75, 1]
	]);
	// The halves split at 2.5 s: 30 W had 110 bpm early and 130 bpm late.
	expect(result.bins[1]).toMatchObject({
		hrEarly: 110,
		hrLate: 130,
		earlySeconds: 1,
		lateSeconds: 1
	});
	expect(result.bins[2]).toMatchObject({ hrEarly: null, hrLate: 140 });
	expect(result.points).toEqual([
		{ power: 10, hr: 100, late: false },
		{ power: 30, hr: 110, late: false },
		{ power: 60, hr: 140, late: true },
		{ power: 30, hr: 130, late: true }
	]);
	expect(result.pointSeconds).toBe(1);
});

it('keeps empty bins between readings at zero and widens bins for high peaks', () => {
	const gap = distribution([sample(0, 0, null), sample(1, 80, null)])!;
	expect(gap.bins.map((bin) => bin.seconds)).toEqual([1, 0, 0, 1]);
	expect(gap.points).toEqual([]);
	const sprint = distribution([sample(0, 100, null), sample(1, 1500, null)])!;
	expect(sprint.width).toBe(50);
	expect(sprint.bins.length).toBeLessThanOrEqual(MAX_BINS);
	expect(sprint.bins.at(-1)).toMatchObject({ from: 1500, seconds: 1 });
});

it('averages the dots down to the budget and has nothing without power', () => {
	const long = Array.from({ length: 100 }, (_, i) => sample(i, 200 + (i % 2) * 10, 150));
	const result = distribution(long, 10)!;
	expect(result.pointSeconds).toBe(10);
	expect(result.points).toHaveLength(10);
	expect(result.points[0]).toEqual({ power: 205, hr: 150, late: false });
	expect(result.points[9].late).toBe(true);
	expect(distribution([sample(0, null, 120)])).toBeNull();
	expect(distribution([])).toBeNull();
});
