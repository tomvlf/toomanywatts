// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import type { LatLng } from '$lib/shared-kernel/value-objects';
import { assignClimbGroups, climbCandidates, resampleByDistance } from './climbGroups';
import { haversineMetres } from './geo';

/** Metres of latitude per degree, close enough for building test paths. */
const DEG = 1 / 111_195;

/** A straight path north from `start`, `lengthM` long, with a point every 10 m. */
function north(start: LatLng, lengthM: number, eastOffsetM = 0): LatLng[] {
	const cos = Math.cos((start.lat * Math.PI) / 180);
	const points: LatLng[] = [];
	for (let d = 0; d <= lengthM; d += 10)
		points.push({ lat: start.lat + d * DEG, lng: start.lng + (eastOffsetM * DEG) / cos });
	return points;
}

const HOME = { lat: 51, lng: 4 };
const ELSEWHERE = { lat: 51.05, lng: 4.05 };

describe('resampleByDistance', () => {
	it('spaces points evenly along an unevenly sampled path', () => {
		const path = [
			HOME,
			{ lat: HOME.lat + 5 * DEG, lng: HOME.lng },
			{ lat: HOME.lat + 100 * DEG, lng: HOME.lng }
		];
		const resampled = resampleByDistance(path, 20);
		expect(resampled).toHaveLength(6);
		for (let i = 1; i < resampled.length; i++)
			expect(haversineMetres(resampled[i - 1], resampled[i])).toBeCloseTo(20, 0);
	});

	it('keeps both ends', () => {
		const path = north(HOME, 95);
		const resampled = resampleByDistance(path, 20);
		expect(resampled[0]).toEqual(path[0]);
		expect(resampled.at(-1)).toEqual(path.at(-1));
	});
});

describe('assignClimbGroups', () => {
	it('puts a later ride up the same hill in the stored climb’s group', () => {
		const groups = assignClimbGroups(
			[{ id: 'b', polyline: north(HOME, 1_000, 8) }],
			[{ id: 'a', polyline: north(HOME, 1_000), groupId: 'g' }]
		);
		expect(groups.get('b')).toBe('g');
	});

	it('tolerates the start and finish being trimmed a little differently', () => {
		const shifted = north({ lat: HOME.lat + 80 * DEG, lng: HOME.lng }, 1_000);
		const groups = assignClimbGroups(
			[{ id: 'b', polyline: shifted }],
			[{ id: 'a', polyline: north(HOME, 1_000) }]
		);
		expect(groups.get('b')).toBe('a');
	});

	it('keeps a short climb apart from a longer one that contains it', () => {
		const groups = assignClimbGroups(
			[{ id: 'short', polyline: north(HOME, 600) }],
			[{ id: 'long', polyline: north(HOME, 3_000) }]
		);
		expect(groups.get('short')).toBe('short');
	});

	it('keeps a parallel road 60 m away apart', () => {
		const groups = assignClimbGroups(
			[{ id: 'b', polyline: north(HOME, 1_000, 60) }],
			[{ id: 'a', polyline: north(HOME, 1_000) }]
		);
		expect(groups.get('b')).toBe('b');
	});

	it('does not merge different climbs that lie along one often-ridden road', () => {
		// Regression: climbs once shared the count of a whole ridden route. Three hills one
		// after another on the same road must stay three climbs.
		const first = north(HOME, 800);
		const second = north({ lat: HOME.lat + 2_000 * DEG, lng: HOME.lng }, 800);
		const third = north({ lat: HOME.lat + 4_000 * DEG, lng: HOME.lng }, 800);
		const groups = assignClimbGroups(
			[
				{ id: 'r2-1', polyline: first },
				{ id: 'r2-2', polyline: second },
				{ id: 'r2-3', polyline: third }
			],
			[
				{ id: 'r1-1', polyline: first },
				{ id: 'r1-2', polyline: second },
				{ id: 'r1-3', polyline: third }
			]
		);
		expect([...groups.values()]).toEqual(['r1-1', 'r1-2', 'r1-3']);
	});

	it('groups repeats of one hill within the same ride', () => {
		const hill = north(HOME, 900);
		const groups = assignClimbGroups(
			[
				{ id: 'rep-1', polyline: hill },
				{ id: 'rep-2', polyline: hill },
				{ id: 'other', polyline: north(ELSEWHERE, 900) }
			],
			[]
		);
		expect(groups.get('rep-1')).toBe('rep-1');
		expect(groups.get('rep-2')).toBe('rep-1');
		expect(groups.get('other')).toBe('other');
	});

	it('leaves a climb without a usable path in its own group', () => {
		const groups = assignClimbGroups(
			[{ id: 'b', polyline: [HOME] }],
			[{ id: 'a', polyline: north(HOME, 500) }]
		);
		expect(groups.get('b')).toBe('b');
	});
});

describe('climbCandidates', () => {
	const fresh = [{ id: 'new', polyline: north(HOME, 500) }];

	it('keeps stored climbs that start within their own length of the new paths', () => {
		// Starts 400 m south of the new climb and runs 600 m north into it.
		const south = { lat: HOME.lat - 400 * DEG, lng: HOME.lng };
		const stored = [
			{ id: 'same', polyline: north(HOME, 480), lengthM: 480, groupId: 'g' },
			{ id: 'reaching', polyline: north(south, 600), lengthM: 600 },
			{ id: 'far', polyline: north(ELSEWHERE, 500), lengthM: 500, groupId: 'g2' },
			{ id: 'short-far', polyline: north(south, 100), lengthM: 100 }
		];
		expect(climbCandidates(fresh, stored)).toEqual([
			{ id: 'same', polyline: stored[0].polyline, groupId: 'g' },
			{ id: 'reaching', polyline: stored[1].polyline }
		]);
	});

	it('never drops a stored climb that assignClimbGroups would match', () => {
		const stored = [{ id: 'same', polyline: north(HOME, 500, 10), lengthM: 500 }];
		const candidates = climbCandidates(fresh, stored);
		expect(assignClimbGroups(fresh, candidates)).toEqual(assignClimbGroups(fresh, stored));
		expect(assignClimbGroups(fresh, candidates).get('new')).toBe('same');
	});

	it('offers nothing without a new path or a stored path', () => {
		expect(climbCandidates([{ id: 'dot', polyline: [HOME] }], [])).toEqual([]);
		expect(climbCandidates(fresh, [{ id: 'dot', polyline: [HOME], lengthM: 0 }])).toEqual([]);
	});
});
