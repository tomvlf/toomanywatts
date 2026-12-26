// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import type { TrackPoint } from '../model';
import { rollup } from './rollup';

const point = (second: number, overrides: Partial<TrackPoint> = {}): TrackPoint => ({
	at: second * 1000,
	lat: 0,
	lng: second / 10000,
	accuracy: null,
	elevation: 100 + second,
	speedMps: 5,
	paused: false,
	grade: null,
	...overrides
});

it('sums distance, gain and moving time over one segment', () => {
	const result = rollup([point(0), point(1), point(2)]);
	expect(result.distance).toBeGreaterThan(20);
	expect(result.elevationGain).toBeCloseTo(2, 5);
	expect(result.movingTime).toBe(2000);
});

it('counts no moving time for paused points and no gain from descents or missing altitude', () => {
	const result = rollup([
		point(0, { paused: true }),
		point(1, { paused: true, elevation: 99 }),
		point(2, { elevation: null }),
		point(3, { elevation: 101 })
	]);
	expect(result.movingTime).toBe(2000);
	expect(result.elevationGain).toBeCloseTo(0, 5);
});

it('reports zero for an empty segment', () => {
	expect(rollup([])).toEqual({ distance: 0, elevationGain: 0, movingTime: 0 });
});

it('leaves a café stop inside a segment out of moving time', () => {
	const fix = (second: number, metres: number): TrackPoint =>
		point(second, { lng: metres / 111_195, speedMps: null, elevation: 50 });
	const hour = Array.from({ length: 3601 }, (_, s) => fix(s, s * 8));
	const later = Array.from({ length: 3601 }, (_, s) => fix(3600 + 1200 + s, 3600 * 8 + 5 + s * 8));
	expect(rollup([...hour, ...later]).movingTime).toBe(7_200_000);
	// Standing still while the file keeps recording is no moving time either.
	const waiting = Array.from({ length: 60 }, (_, s) => point(3 + s, { lng: 0.0003, speedMps: 0 }));
	expect(rollup([point(0), point(1), point(2), ...waiting]).movingTime).toBe(2000);
});

it('counts a climb in full but no altitude noise or drift at a stop', () => {
	const heights = (at: (second: number) => number, overrides: Partial<TrackPoint> = {}) =>
		rollup(Array.from({ length: 1000 }, (_, s) => point(s, { elevation: at(s), ...overrides })))
			.elevationGain;
	const noise = (s: number) => ((s * 7919) % 11) / 11 - 0.5;
	expect(heights((s) => 100 + noise(s))).toBe(0);
	// 100 m up, then down again.
	const hill = heights((s) => (s < 500 ? s / 5 : 200 - s / 5) + noise(s));
	expect(hill).toBeGreaterThan(98);
	expect(hill).toBeLessThan(102);
	expect(heights((s) => 100 + s / 50, { speedMps: 0 })).toBe(0);
});

it('needs a rise of 10 m from the phone, whose GPS altitude wanders', () => {
	const climbed = (accuracy: number | null, at: (second: number) => number) =>
		rollup(Array.from({ length: 3600 }, (_, s) => point(s, { accuracy, elevation: at(s) })))
			.elevationGain;
	// A flat hour whose altitude slowly drifts 4 m up and down.
	const flat = (s: number) => 100 + 4 * Math.sin(s / 60);
	expect(climbed(4, flat)).toBe(0);
	expect(climbed(null, flat)).toBeGreaterThan(50);
	// A real climb still counts in full.
	expect(climbed(4, (s) => s / 10)).toBeGreaterThan(355);
});
