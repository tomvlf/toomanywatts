// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import { LAND_POINTS, LAND_SPAN } from '../../domain/activity-streams/land';
import {
	bucketKilometres,
	distanceSpans,
	landPoints,
	placeClimbs,
	planeFrame,
	routePlane
} from './route-spans';

/** One fix per second at 10 m/s. */
const progress = (seconds: number) => ({
	seconds: Float64Array.from({ length: seconds + 1 }, (_, i) => i),
	metres: Float64Array.from({ length: seconds + 1 }, (_, i) => i * 10),
	climbed: new Float64Array(seconds + 1),
	measuredClimb: true
});

describe('distanceSpans', () => {
	it('cuts every kilometre when asked, ending with the real rest', () => {
		const spans = distanceSpans(progress(240), { rows: 12, every: 1 });
		expect(spans.map(({ fromKm, toKm }) => [fromKm, toKm])).toEqual([
			[0, 1],
			[1, 2],
			[2, 2.4]
		]);
		expect(spans[1]).toMatchObject({ from: 100, to: 200 });
		expect(spans[2].to).toBe(241);
	});

	it('picks the shortest length within the row limit', () => {
		// 62 km: 5 km would give 13 rows.
		const spans = distanceSpans(progress(6200), { rows: 12 });
		expect(spans[0]).toMatchObject({ fromKm: 0, toKm: 10 });
		expect(spans).toHaveLength(7);
	});

	it('folds a few stray metres into the last split and skips an empty route', () => {
		const spans = distanceSpans(progress(202), { rows: 12, every: 1 });
		expect(spans).toHaveLength(2);
		expect(spans[1].toKm).toBeCloseTo(2.02);
		expect(distanceSpans(progress(0), { rows: 12 })).toEqual([]);
	});
});

describe('routePlane', () => {
	it('centres the route, north up, with the longer side at the land span', () => {
		const plane = routePlane([
			{ lat: 50, lng: 4 },
			null,
			{ lat: 50.1, lng: 4 },
			{ lat: 50.1, lng: 4.05 }
		])!;
		expect(plane[1]).toBeNull();
		// North is up: the larger latitude has the smaller y.
		expect(plane[0]![1]).toBeCloseTo(LAND_SPAN / 2);
		expect(plane[2]![1]).toBeCloseTo(-LAND_SPAN / 2);
		// 0.05 degrees of longitude at 50 north is about a third of 0.1 degrees of latitude.
		expect(plane[3]![0] - plane[2]![0]).toBeCloseTo(LAND_SPAN * 0.32, 1);
	});

	it('draws no route without two different positions', () => {
		expect(routePlane([null, { lat: 1, lng: 1 }])).toBeNull();
		expect(
			routePlane([
				{ lat: 1, lng: 1 },
				{ lat: 1, lng: 1 }
			])
		).toBeNull();
	});
});

describe('planeFrame', () => {
	it('is null without two different positions', () => {
		expect(planeFrame([null, { lat: 1, lng: 1 }])).toBeNull();
		expect(
			planeFrame([
				{ lat: 1, lng: 1 },
				{ lat: 1, lng: 1 }
			])
		).toBeNull();
	});

	it('agrees with routePlane: the frame produces the same plane', () => {
		const positions = [
			{ lat: 50, lng: 4 },
			null,
			{ lat: 50.1, lng: 4 },
			{ lat: 50.1, lng: 4.05 }
		];
		const frame = planeFrame(positions)!;
		expect(routePlane(positions, frame)).toEqual(routePlane(positions));
	});
});

it('caps the land points and leaves out places without altitude', () => {
	const plane = Array.from({ length: 600 }, (_, i): [number, number] => [i / 600, 0]);
	const points = landPoints(
		plane,
		plane.map((_, i) => (i < 100 ? null : i))
	);
	expect(points).toHaveLength(LAND_POINTS);
	expect(points[0].alt).toBe(100);
	expect(points.at(-1)!.alt).toBe(599);
	expect(landPoints(plane.slice(0, 2), [5, null])).toEqual([{ x: 0, y: 0, alt: 5 }]);
});

it('rules the chart in kilometres', () => {
	expect(bucketKilometres(progress(200), [0, 50, 100])).toEqual([0, 0.5, 1]);
});

describe('placeClimbs', () => {
	const point = (at: number) => ({ at, lat: 50, lng: 4 });
	const track = {
		id: 't',
		startedAt: 1_000,
		segments: [{ points: Array.from({ length: 100 }, (_, i) => point(1_000 + i * 1000)) }]
	} as unknown as Parameters<typeof placeClimbs>[0];
	const line = { startAt: 1_000, duration: 80 };
	const climb = (startIdx: number, endIdx: number) =>
		({ id: `${startIdx}`, startIdx, endIdx }) as Parameters<typeof placeClimbs>[2][number];

	it('puts a climb on the session clock and cuts it where the samples end', () => {
		const placed = placeClimbs(track, line, [climb(10, 40), climb(60, 95)]);
		expect(placed.map(({ span }) => span)).toEqual([
			{ from: 10, to: 40 },
			{ from: 60, to: 80 }
		]);
	});

	it('leaves out a climb whose fixes are gone or lie outside the activity', () => {
		expect(placeClimbs(track, line, [climb(90, 95), climb(50, 500), climb(9, 9)])).toEqual([]);
	});
});
