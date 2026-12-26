// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import { segmentSpeeds } from './track-speed';

/** Metres in one degree of latitude on the sphere the app measures with. */
const METRES_PER_DEGREE = (Math.PI * 6_371_000) / 180;
/** Points due north of each other: the second they were measured and the metres run so far. */
const line = (points: readonly (readonly [second: number, metres: number])[]) =>
	points.map(([second, metres]) => ({
		at: second * 1000,
		lat: 51 + metres / METRES_PER_DEGREE,
		lng: 4
	}));

it('finds a steady pace at every point, also at the start and the finish', () => {
	const steady = line(Array.from({ length: 30 }, (_, i) => [i, i * 3] as const));
	for (const speed of segmentSpeeds('run', steady)) expect(speed).toBeCloseTo(3, 1);
});

it('evens out the wobble of the GPS from second to second', () => {
	// 3 m/s, but every other second is measured 1 m too far on: 1 and 5 m/s in turn.
	const wobbly = line(Array.from({ length: 40 }, (_, i) => [i, i * 3 + (i % 2)] as const));
	const speeds = segmentSpeeds('run', wobbly).slice(6, -6);
	for (const speed of speeds) expect(Math.abs(speed! - 3)).toBeLessThan(0.25);
});

it('works for a file with a point every 8 seconds', () => {
	const sparse = line(Array.from({ length: 10 }, (_, i) => [i * 8, i * 24] as const));
	for (const speed of segmentSpeeds('run', sparse)) expect(speed).toBeCloseTo(3, 1);
});

it('says nothing across a long silence or a jump nobody can run', () => {
	// A minute without points, then a leap of 900 m in one second.
	const broken = line([
		[0, 0],
		[1, 3],
		[61, 183],
		[62, 1083],
		[63, 1086]
	]);
	const speeds = segmentSpeeds('run', broken);
	expect(speeds[0]).toBeCloseTo(3, 1);
	expect(speeds[1]).toBeCloseTo(3, 1);
	expect(speeds[2]).toBeNull();
	expect(speeds[3]).toBeCloseTo(3, 1);
	expect(speeds[4]).toBeCloseTo(3, 1);
});

it('has no speed for a single point or for two points at the same moment', () => {
	expect(segmentSpeeds('run', line([[0, 0]]))).toEqual([null]);
	expect(
		segmentSpeeds(
			'run',
			line([
				[5, 0],
				[5, 3]
			])
		)
	).toEqual([null, null]);
	expect(segmentSpeeds('run', [])).toEqual([]);
});
