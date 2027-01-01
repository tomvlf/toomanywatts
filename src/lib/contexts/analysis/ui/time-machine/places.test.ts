// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import { placesFor } from '../../application/queries/time-machine';
import { placeRoad, PLACES } from './places';

it('has a road for every place, and no others', () => {
	const ids = ['ride', 'run', 'swim', 'row'].flatMap((sport) =>
		placesFor(sport).map(({ id }) => id)
	);
	expect([...PLACES].sort()).toEqual(ids.sort());
});

describe.each(PLACES)('%s', (id) => {
	it.each([
		[390, 300],
		[360, 170],
		[1100, 700]
	])('keeps its road on the picture at %i x %i', (w, h) => {
		const { points, wide } = placeRoad(id, w, h);
		expect(points).toHaveLength(601);
		// The road comes in from the left edge and stays inside.
		for (const [x, y] of points.slice(60)) {
			expect(x).toBeGreaterThan(0);
			expect(x).toBeLessThan(w);
			expect(y).toBeGreaterThan(0);
			expect(y).toBeLessThan(h);
			expect(wide(y)).toBeGreaterThan(0);
		}
	});
});
