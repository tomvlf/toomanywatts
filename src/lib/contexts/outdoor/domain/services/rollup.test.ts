// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import type { TrackPoint } from '../model';
import { rollup } from './rollup';

const point = (second: number, overrides: Partial<TrackPoint> = {}): TrackPoint => ({
	at: second * 1000,
	lat: 0,
	lng: second / 10000,
	accuracy: 2,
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
