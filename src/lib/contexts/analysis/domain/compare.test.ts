// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import { speedFromPower } from '$lib/shared-kernel/road-model';
import {
	bestsOn,
	eventSeconds,
	holdCurve,
	holdTime,
	outputFor,
	type HoldCurve,
	type HoldPoint
} from './compare';

const points = (rows: Record<number, number>): HoldPoint[] =>
	Object.entries(rows).map(([seconds, output]) => ({ seconds: +seconds, output }));
const ride = holdCurve(points({ 5: 950, 60: 520, 300: 325, 1200: 277 }), 263)!;
const minutes = (seconds: number | null) => (seconds === null ? null : seconds / 60);
const climb = (curve: HoldCurve, metres: number, gain: number, kg: number) =>
	eventSeconds(curve, metres, (watts) => {
		const grade = (100 * gain) / Math.sqrt(metres * metres - gain * gain);
		const speed = speedFromPower(watts, grade, {
			massKg: kg + 9,
			crr: 0.005,
			cdA: gain ? 0.36 : 0.3
		});
		return speed.ok ? speed.value / 3.6 : null;
	});
const race = (curve: HoldCurve, metres: number) => eventSeconds(curve, metres, (speed) => speed);

describe('best efforts of a day', () => {
	const efforts = [
		{ day: 100, points: points({ 60: 400, 300: 300 }) },
		{ day: 189, points: points({ 60: 380, 300: 310 }) },
		{ day: 190, points: points({ 60: 900 }) }
	];
	it('takes the best of 90 days, the day itself included and later ones not', () => {
		expect(bestsOn(efforts, 189)).toEqual(points({ 60: 400, 300: 310 }));
		expect(bestsOn(efforts, 190)).toEqual(points({ 60: 900, 300: 310 }));
	});
	it('is empty before the first activity and skips broken values', () => {
		expect(bestsOn(efforts, 99)).toEqual([]);
		expect(bestsOn([{ day: 1, points: points({ 60: NaN, 300: 0 }) }], 1)).toEqual([]);
	});
});

describe('the curve', () => {
	it('uses the threshold as the hour, unless a measured hour is better', () => {
		expect(holdCurve([], 263)).toEqual(points({ 3600: 263 }));
		expect(holdCurve(points({ 3600: 270 }), 263)).toEqual(points({ 3600: 270 }));
		expect(holdCurve(points({ 3600: 240 }), 263)).toEqual(points({ 3600: 263 }));
	});
	it('never rises with time: an easy 20 minutes does not count below the threshold', () => {
		expect(holdCurve(points({ 60: 500, 1200: 200 }), 263)).toEqual(
			points({ 60: 500, 1200: 263, 3600: 263 })
		);
	});
	it('is null without data', () => {
		expect(holdCurve([], null)).toBeNull();
		expect(holdCurve([], 0)).toBeNull();
	});
	it('meets its points, falls between them, and knows nothing shorter', () => {
		expect(outputFor(ride, 5)).toBe(950);
		expect(outputFor(ride, 300)).toBeCloseTo(325);
		expect(outputFor(ride, 3600)).toBe(263);
		expect(outputFor(ride, 600)!).toBeGreaterThan(277);
		expect(outputFor(ride, 600)!).toBeLessThan(325);
		expect(outputFor(ride, 1)).toBeNull();
	});
	it('fades past the hour, but is not carried on past a short effort', () => {
		expect(outputFor(ride, 7200)!).toBeCloseTo(263 * 2 ** -(0.06 / 1.06));
		expect(outputFor(holdCurve(points({ 60: 500, 300: 325 }), null)!, 600)).toBeNull();
	});
});

describe('how long', () => {
	it('is the inverse of the curve', () => {
		for (const seconds of [20, 60, 700, 1200, 2400, 3600, 9000]) {
			const hold = holdTime(ride, outputFor(ride, seconds)!)!;
			expect(hold.kind).toBe('about');
			expect(hold.seconds).toBeCloseTo(seconds, 3);
		}
	});
	it('gives the longest time on a flat stretch', () => {
		expect(holdTime(holdCurve(points({ 1200: 200 }), 263)!, 263)!.seconds).toBeCloseTo(3600);
	});
	it('gives a bound where the curve ends', () => {
		expect(holdTime(ride, 951)).toEqual({ kind: 'under', seconds: 5 });
		expect(holdTime(ride, 120)).toEqual({ kind: 'over', seconds: 4 * 3600 });
		expect(holdTime(holdCurve(points({ 60: 500, 300: 325 }), null)!, 200)).toEqual({
			kind: 'over',
			seconds: 300
		});
		expect(holdTime(ride, 0)).toBeNull();
	});
});

describe('climbs and races', () => {
	it('gives plausible climb times for 263 W and 72.6 kg', () => {
		expect(minutes(climb(ride, 21000, 1569, 72.6))).toBeCloseTo(93.7, 1);
		expect(minutes(climb(ride, 14400, 1103, 72.6))).toBeCloseTo(64.3, 1);
		expect(minutes(climb(ride, 17000, 1168, 72.6))).toBeCloseTo(69.9, 1);
		expect(minutes(climb(ride, 1391, 128, 72.6))).toBeCloseTo(6.1, 1);
		expect(minutes(climb(ride, 40000, 0, 72.6))).toBeCloseTo(63.2, 1);
	});
	it('is faster with more power and slower with more weight', () => {
		const strong = holdCurve(points({ 5: 1000, 60: 560, 300: 350, 1200: 295 }), 280)!;
		const usual = climb(ride, 21000, 1569, 72.6)!;
		expect(climb(strong, 21000, 1569, 72.6)!).toBeLessThan(usual);
		expect(climb(ride, 21000, 1569, 78)!).toBeGreaterThan(usual);
	});
	it("follows Riegel's rule past the hour", () => {
		const run = holdCurve([], 1000 / 292)!;
		const half = race(run, 21097.5)!;
		expect(race(run, 42195)! / half).toBeCloseTo(2 ** 1.06, 3);
		expect(minutes(half)).toBeCloseTo(106, 1);
	});
	it('gives nothing where the curve gives nothing', () => {
		expect(race(holdCurve([], 1000 / 292)!, 5000)).toBeNull();
		expect(race(holdCurve(points({ 300: 4 }), null)!, 10000)).toBeNull();
		expect(race(holdCurve([], 1)!, 42195)).toBeNull();
		expect(eventSeconds(ride, 21000, () => null)).toBeNull();
	});
});
