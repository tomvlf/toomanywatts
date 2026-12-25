// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import {
	bestMeanPower,
	everySecond,
	heartRateStress,
	intensityStress,
	normalizedPower
} from './load-math';

const series = (values: (number | null)[], start = 0) =>
	values.map((value, i) => ({ at: start + i * 1000, value }));

it('finds the best mean over consecutive seconds, measured zeroes included', () => {
	expect(bestMeanPower(series([100, 200, 300, 0, 400]), 2)).toBe(250);
	expect(bestMeanPower(series([0, 0, 0]), 3)).toBe(0);
});

it('never bridges a dropout or a time step other than one second', () => {
	expect(bestMeanPower(series([300, null, 300, 300]), 3)).toBeNull();
	const paused = [...series([300, 300]), ...series([300, 300], 5000)];
	expect(bestMeanPower(paused, 3)).toBeNull();
	expect(bestMeanPower(paused, 2)).toBe(300);
	expect(bestMeanPower([], 1)).toBeNull();
});

const readings = (times: number[]) => times.map((at) => ({ at, value: at }));

it('lets each reading of a sparse file stand for the seconds since the last one', () => {
	const sparse = everySecond(readings([0, 3000, 5000]));
	expect(sparse.map((s) => [s.at, s.value])).toEqual([
		[0, 0],
		[1000, 3000],
		[2000, 3000],
		[3000, 3000],
		[4000, 5000],
		[5000, 5000]
	]);
	// A step over ten seconds is a pause, also in a sparse file.
	const paused = everySecond(readings([0, 4000, 8000, 60_000, 64_000]));
	expect(paused.map((s) => s.at / 1000)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 60, 61, 62, 63, 64]);
});

it('leaves a file with a reading every second alone, dropouts and pauses included', () => {
	// Seconds 100 and 200 are missing, and the clock stood still for five seconds at 300.
	const dense = readings(
		Array.from({ length: 400 }, (_, i) => (i < 300 ? i : i + 5) * 1000).filter(
			(at) => at !== 100_000 && at !== 200_000
		)
	);
	expect(everySecond(dense)).toBe(dense);
	expect(everySecond([])).toEqual([]);
});

it('absorbs clock jitter without opening gaps or counting a second twice', () => {
	const jitter = everySecond(
		Array.from({ length: 600 }, (_, i) => ({ at: 7 + i * 1004, value: 1 }))
	);
	expect(jitter.every((s, i) => s.at === 7 + i * 1000)).toBe(true);
	expect(jitter).toHaveLength(602);
	const twice = everySecond([
		{ at: 0, power: null, hr: 140 },
		{ at: 300, power: 200, hr: 150 },
		{ at: 1000, power: 210, hr: null }
	]);
	expect(twice).toEqual([
		{ at: 0, power: 200, hr: 140 },
		{ at: 1000, power: 210, hr: null }
	]);
});

it('keeps normalized power through many short pauses, but not through missing power', () => {
	// An hour of riding with a one-minute stop after every two minutes.
	const pauses = Array.from({ length: 30 }, (_, i) =>
		series(Array(120).fill(200), i * 180_000)
	).flat();
	expect(normalizedPower(pauses)).toBeCloseTo(200);
	const missing = series(Array.from({ length: 1000 }, (_, i) => (i % 100 < 25 ? null : 200)));
	expect(normalizedPower(missing)).toBeNull();
	// Stretches under 30 s never hold a full window.
	const bits = series(Array.from({ length: 1000 }, (_, i) => (i % 29 === 0 ? null : 200)));
	expect(normalizedPower(bits)).toBeNull();
});

describe('heartRateStress', () => {
	const range = { resting: 50, max: 185 };
	const hour = (hr: number | null) => Array.from({ length: 3600 }, () => hr);

	it('gives an hour at threshold heart rate 100 points', () => {
		expect(heartRateStress(hour(165), 165, range)).toBeCloseTo(100);
	});

	it('scores an easy hour lower than the squared ratio does', () => {
		expect(heartRateStress(hour(130), 165, range)).toBeCloseTo(42.3, 1);
		expect(intensityStress(hour(130), 165)).toBeCloseTo(62.1, 1);
	});

	it('hardly depends on the maximum', () => {
		const lower = heartRateStress(hour(130), 165, { resting: 50, max: 175 })!;
		expect(Math.abs(lower - heartRateStress(hour(130), 165, range)!)).toBeLessThan(2);
	});

	it('counts heart rates outside the range as its ends', () => {
		expect(heartRateStress(hour(45), 165, range)).toBe(0);
		expect(heartRateStress(hour(200), 165, range)).toBe(heartRateStress(hour(185), 165, range));
	});

	it('is unknown with too many gaps or a threshold outside the range', () => {
		expect(heartRateStress([...hour(150), ...hour(null)], 165, range)).toBeNull();
		expect(heartRateStress(hour(150), 190, range)).toBeNull();
	});
});
