// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import { ALL_SPORTS } from './heatmap';
import { mercator } from './mercator';
import { createRoadIndex, spotAt, type RoadUse } from './roads-nearby';

/** A street due north from 50.8, `metresEast` of 3.6 degrees. */
const METRE_EAST = 1 / (111_320 * Math.cos((50.8 * Math.PI) / 180));
const street = (metresEast = 0) =>
	Array.from({ length: 100 }, (_, i) => [50.8 + i * 0.0002, 3.6 + metresEast * METRE_EAST]).flat();
const tap = (metresEast = 0, lat = 50.81, reach = 0) =>
	spotAt(...mercator(lat, 3.6 + metresEast * METRE_EAST), reach);

const ids = (found: readonly RoadUse[]) => found.map(({ id }) => id);

describe('createRoadIndex', () => {
	it('finds who used the road, whichever side GPS put them, and not the next street', () => {
		const index = createRoadIndex();
		index.add({ id: 'a', sport: 'ride', lines: [street()] });
		index.add({ id: 'b', sport: 'ride', lines: [street(10)] });
		index.add({ id: 'next', sport: 'ride', lines: [street(60)] });
		expect(ids(index.near('ride', tap(2)))).toEqual(['a', 'b']);
		expect(ids(index.near('ride', tap(60)))).toEqual(['next']);
		expect(ids(index.near('ride', tap(200)))).toEqual([]);
		// Past the end of the street.
		expect(ids(index.near('ride', tap(0, 50.83)))).toEqual([]);
	});

	it('reaches as wide as the finger on a map that is zoomed out', () => {
		const index = createRoadIndex();
		index.add({ id: 'a', sport: 'ride', lines: [street()] });
		expect(ids(index.near('ride', tap(200, 50.81, 300 / 25_000_000)))).toEqual(['a']);
	});

	it('keeps to the chosen sport, or takes every one', () => {
		const index = createRoadIndex();
		index.add({ id: 'a', sport: 'ride', lines: [street()] });
		index.add({ id: 'r', sport: 'run', lines: [street()] });
		expect(ids(index.near('run', tap()))).toEqual(['r']);
		expect(ids(index.near(ALL_SPORTS, tap()))).toEqual(['a', 'r']);
	});

	it('never calls the gap between two lines or around an unreadable fix a road', () => {
		const index = createRoadIndex();
		const [south, north] = [
			[50.8, 3.6, 50.801, 3.6],
			[50.819, 3.6, 50.82, 3.6]
		];
		index.add({ id: 'two', sport: 'ride', lines: [south, north] });
		index.add({ id: 'hole', sport: 'ride', lines: [[...south, NaN, NaN, ...north]] });
		index.add({ id: 'point', sport: 'ride', lines: [[50.81, 3.6]] });
		expect(ids(index.near('ride', tap()))).toEqual([]);
		expect(ids(index.near('ride', tap(0, 50.8005)))).toEqual(['two', 'hole']);
	});
});

it('widens the spot to what GPS can tell apart, further north by more of the map', () => {
	const [equator, north] = [spotAt(0.5, 0.5, 0), spotAt(0.5, mercator(60, 0)[1], 0)];
	expect(equator.radius * 40_075_016.7).toBeCloseTo(15);
	expect(north.radius / equator.radius).toBeCloseTo(2);
	expect(spotAt(0.5, 0.5, 0.01).radius).toBe(0.01);
});
