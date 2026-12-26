// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import type { ProfilePoint } from '$lib/shared-kernel/elevation-profile';
import type { RunStep } from '../../application/dto';
import { courseDisc, unplannedDisc, workoutDisc, TURN_SECONDS } from './ride-pieces';

const target = (
	watts: number | null,
	percent: number | null = null,
	pace: number | null = null
) => ({
	watts,
	percent,
	pace,
	hr: null
});

const step = (
	seconds: number,
	from: ReturnType<typeof target>,
	to: ReturnType<typeof target> = from,
	phase: RunStep['phase'] = 'main'
): RunStep => ({ seconds, phase, from, to, cadence: null });

describe('workoutDisc', () => {
	it('lays one piece per step, heights against the FTP and the zone of the average', () => {
		const steps = [
			step(600, target(null, 50)),
			step(300, target(null, 100), target(null, 110)),
			step(600, target(null, 50))
		];
		const disc = workoutDisc(steps, [600, 300, 600], 250, { index: 1, inStep: 60 });
		expect(disc.total).toBe(1500);
		expect(disc.at).toBe(660);
		expect(disc.pieces).toHaveLength(3);
		expect(disc.pieces[0]).toEqual({
			from: 0,
			to: 600,
			tone: 1,
			heights: [0.5 / 1.3, 0.5 / 1.3],
			gap: true
		});
		// 105% of FTP on average is zone 4 (floors 55, 76, 91).
		expect(disc.pieces[1]).toEqual({
			from: 600,
			to: 900,
			tone: 4,
			heights: [1 / 1.3, 1.1 / 1.3],
			gap: true
		});
		expect(disc.unplanned).toBeUndefined();
	});

	it('resolves watt targets against the FTP, and against the hardest step without one', () => {
		const steps = [step(60, target(100)), step(60, target(250)), step(60, target(125))];
		const withFtp = workoutDisc(steps, [60, 60, 60], 250, null);
		expect(withFtp.pieces[1]!.heights).toEqual([1 / 1.3, 1 / 1.3]);
		expect(withFtp.pieces[1]!.tone).toBe(4);
		expect(withFtp.at).toBeNull();
		const withoutFtp = workoutDisc(steps, [60, 60, 60], null, null);
		expect(withoutFtp.pieces[1]!.heights).toEqual([1 / 1.3, 1 / 1.3]);
		expect(withoutFtp.pieces[0]!.heights).toEqual([0.4 / 1.3, 0.4 / 1.3]);
		expect(withoutFtp.pieces.every((piece) => piece.tone === 0)).toBe(true);
	});

	it('leaves the vinyl showing for a step with no power target', () => {
		const pace = target(null, null, 300);
		const steps = [step(60, target(null, 80)), step(60, pace), step(60, target(null, 90))];
		const disc = workoutDisc(steps, [60, 60, 60], 250, null);
		expect(disc.pieces).toHaveLength(2);
		expect(disc.pieces[1]!.from).toBe(120);
		expect(disc.total).toBe(180);
	});

	it('cuts an extended ramp into the ramp and a level piece at its end value', () => {
		const steps = [step(120, target(null, 80), target(null, 120))];
		const disc = workoutDisc(steps, [180], 250, { index: 0, inStep: 150 });
		expect(disc.pieces).toEqual([
			{ from: 0, to: 120, tone: 4, heights: [0.8 / 1.3, 1.2 / 1.3], gap: false },
			{ from: 120, to: 180, tone: 4, heights: [1.2 / 1.3, 1.2 / 1.3], gap: true }
		]);
		expect(disc.total).toBe(180);
		expect(disc.at).toBe(150);
	});

	it('holds an extended constant step as one piece over its whole length', () => {
		const disc = workoutDisc([step(120, target(200))], [180], 250, null);
		expect(disc.pieces).toEqual([
			{ from: 0, to: 180, tone: 3, heights: [0.8 / 1.3, 0.8 / 1.3], gap: true }
		]);
	});

	it('places the ride by the steps before it, skipped seconds included', () => {
		const steps = [step(60, target(100)), step(60, target(200)), step(60, target(300))];
		// The first step was skipped after 10 s: the disc still winds its whole 60 s.
		const disc = workoutDisc(steps, [60, 60, 60], 250, { index: 2, inStep: 5 });
		expect(disc.at).toBe(125);
		expect(disc.total).toBe(180);
	});
});

describe('courseDisc', () => {
	const point = (d: number, alt: number): ProfilePoint => ({ d, alt, grade: 0 });
	it('winds the road into pieces of one steepness and places the distance ridden', () => {
		const points = [point(0, 100), point(10, 100), point(20, 104), point(30, 112)];
		const disc = courseDisc(points, 30, 15);
		expect(disc.total).toBe(30);
		expect(disc.at).toBe(15);
		expect(disc.pieces.length).toBeGreaterThan(0);
		expect(disc.pieces.at(-1)!.to).toBe(30);
		expect(disc.pieces.every((piece) => !piece.gap)).toBe(true);
		expect(courseDisc(points, 30, null).at).toBeNull();
	});
});

describe('unplannedDisc', () => {
	it('winds one turn of ridden minutes, power against the FTP', () => {
		const disc = unplannedDisc(
			[
				{ power: 125, speed: null },
				{ power: 250, speed: null },
				{ power: null, speed: null }
			],
			250,
			150
		);
		expect(disc.total).toBe(TURN_SECONDS);
		expect(disc.at).toBe(150);
		expect(disc.unplanned).toBe(true);
		expect(disc.pieces).toEqual([
			{ from: 0, to: 60, tone: 1, heights: [0.5 / 1.3, 0.5 / 1.3], gap: false },
			{ from: 60, to: 120, tone: 4, heights: [1 / 1.3, 1 / 1.3], gap: false }
		]);
	});

	it('falls back to the speed against the fastest minute, with tone 0', () => {
		const disc = unplannedDisc(
			[
				{ power: null, speed: 5 },
				{ power: 200, speed: 10 },
				{ power: null, speed: 2.5 }
			],
			null,
			90
		);
		expect(disc.pieces).toEqual([
			{ from: 0, to: 60, tone: 0, heights: [0.3, 0.3], gap: false },
			{ from: 60, to: 120, tone: 0, heights: [0.6, 0.6], gap: false },
			{ from: 120, to: 180, tone: 0, heights: [0.15, 0.15], gap: false }
		]);
	});

	it('keeps the last 59 minutes beside the one being ridden, and wraps the place', () => {
		const minutes = Array.from({ length: 70 }, () => ({ power: 100, speed: null }));
		const disc = unplannedDisc(minutes, 250, TURN_SECONDS + 30);
		expect(disc.pieces).toHaveLength(60);
		expect(disc.pieces[0]!.from).toBe(0);
		expect(disc.at).toBe(30);
		// The minute being ridden, the only hard one, lies under the needle.
		const hard = [...minutes, { power: 250, speed: null }];
		const later = unplannedDisc(hard, 250, 70 * 60 + 30);
		const under = later.pieces.find((piece) => piece.from <= later.at! && later.at! < piece.to);
		expect(under?.tone).toBe(4);
		expect(unplannedDisc(minutes, 250, null).at).toBeNull();
		expect(unplannedDisc([], 250, -30).at).toBe(TURN_SECONDS - 30);
	});
});
