// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import { mercator } from './heatmap-lines';
import { createRoadGrid } from './new-road';

const LAT = 50.85;
const PER_DEGREE = (Math.PI / 180) * 6_371_008.8;

/** A line through points given in metres east and north of one place, a fix every `step` m. */
function line(points: readonly (readonly [number, number])[], step = 7) {
	const xs: number[] = [];
	const ys: number[] = [];
	const put = ([east, north]: readonly [number, number]) => {
		const lat = LAT + north / PER_DEGREE;
		const [x, y] = mercator(lat, 4.35 + east / PER_DEGREE / Math.cos((LAT * Math.PI) / 180));
		xs.push(x);
		ys.push(y);
	};
	put(points[0]);
	for (let i = 1; i < points.length; i++) {
		const [a, b] = [points[i - 1], points[i]];
		const parts = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / step));
		for (let p = 1; p <= parts; p++)
			put([a[0] + ((b[0] - a[0]) * p) / parts, a[1] + ((b[1] - a[1]) * p) / parts]);
	}
	return { xs, ys };
}
const road = (length: number, north = 0, step = 7) =>
	line(
		[
			[0, north],
			[length, north]
		],
		step
	);

describe('new road', () => {
	it('counts a road once, however often it is ridden', () => {
		const grid = createRoadGrid();
		const first = grid.ride([road(5000)]);
		expect(first.newKm).toBeCloseTo(5, 2);
		expect(first.stretches.map((s) => s.fresh)).toEqual([true]);
		const again = grid.ride([road(5000)]);
		expect(again.newKm).toBe(0);
		expect(again.stretches.map((s) => s.fresh)).toEqual([false]);
	});

	it('takes the other side of the street for the same road, a road 100 m away for another', () => {
		const grid = createRoadGrid();
		grid.ride([road(3000)]);
		expect(grid.ride([road(3000, 10)]).newKm).toBe(0);
		expect(grid.ride([road(3000, 100)]).newKm).toBeCloseTo(3, 1);
	});

	it('does not depend on how often the device wrote a fix', () => {
		const grid = createRoadGrid();
		expect(grid.ride([road(4000, 0, 200)]).newKm).toBeCloseTo(4, 2);
		// A sparse first ride leaves no holes for a dense second one to fill.
		expect(grid.ride([road(4000)]).newKm).toBe(0);
	});

	it('cuts the line where new road starts, keeping it connected', () => {
		const grid = createRoadGrid();
		grid.ride([road(2000)]);
		const { stretches, newKm } = grid.ride([road(5000)]);
		expect(stretches.map((s) => s.fresh)).toEqual([false, true]);
		expect(stretches[0].xs.at(-1)).toBe(stretches[1].xs[0]);
		expect(newKm).toBeGreaterThan(2.9);
		expect(newKm).toBeLessThanOrEqual(3);
	});

	it('ignores a crossing: one known spot does not break up a new road', () => {
		const grid = createRoadGrid();
		grid.ride([
			line([
				[1000, -1000],
				[1000, 1000]
			])
		]);
		const { stretches, newKm } = grid.ride([road(2000)]);
		// The crossed street is up to three cells wide, about 72 m, so it may be cut out; the
		// rest of the road is new.
		expect(stretches.filter((s) => s.fresh).length).toBeLessThanOrEqual(2);
		expect(newKm).toBeGreaterThan(1.9);
	});

	it('does not count a short wander off a known road', () => {
		const grid = createRoadGrid();
		grid.ride([road(2000)]);
		const { stretches, newKm } = grid.ride([
			line([
				[0, 0],
				[1000, 0],
				[1000, 65],
				[1010, 65],
				[1010, 0],
				[2000, 0]
			])
		]);
		expect(newKm).toBe(0);
		expect(stretches.map((s) => s.fresh)).toEqual([false]);
	});

	it('adds the way back over a new road once, but draws both ways as new', () => {
		const grid = createRoadGrid();
		const { stretches, newKm } = grid.ride([
			line([
				[0, 0],
				[3000, 0],
				[0, 0]
			])
		]);
		expect(newKm).toBeGreaterThan(2.95);
		expect(newKm).toBeLessThan(3.1);
		expect(stretches.map((s) => s.fresh)).toEqual([true]);
	});

	it('draws and counts nothing across a kilometre without a fix', () => {
		const grid = createRoadGrid();
		const { stretches, newKm } = grid.ride([
			line([
				[0, 0],
				[500, 0]
			]),
			line(
				[
					[1000, 0],
					[1500, 0],
					[9000, 0]
				],
				8000
			)
		]);
		expect(newKm).toBeCloseTo(1, 2);
		expect(stretches).toHaveLength(2);
	});

	it('keeps to the grid at the edge of the world', () => {
		const grid = createRoadGrid();
		const edge = { xs: [0, 0.00001], ys: [0.5, 0.5] };
		expect(grid.ride([edge]).newKm).toBeCloseTo(0.4, 1);
		expect(grid.ride([edge]).newKm).toBe(0);
	});

	it('finds the known length of a street plan ridden with GPS drift', () => {
		// Streets 400 m apart; each ride strings together ten blocks at random.
		let seed = 7;
		const random = () => (seed = (seed * 16_807) % 2_147_483_647) / 2_147_483_647;
		const noise = () => (random() + random() + random() - 1.5) * 10;
		const grid = createRoadGrid();
		const blocks = new Set<string>();
		let found = 0;
		for (let ride = 0; ride < 60; ride++) {
			let [x, y] = [0, 0];
			const corners: [number, number][] = [[0, 0]];
			for (let leg = 0; leg < 10; leg++) {
				const [dx, dy] = [
					[1, 0],
					[-1, 0],
					[0, 1],
					[0, -1]
				][Math.floor(random() * 4)];
				blocks.add(
					[x, y, x + dx, y + dy].join() < [x + dx, y + dy, x, y].join()
						? [x, y, x + dx, y + dy].join()
						: [x + dx, y + dy, x, y].join()
				);
				[x, y] = [x + dx, y + dy];
				corners.push([x * 400, y * 400]);
			}
			// The drift moves the whole ride and wobbles at every corner.
			const [east, north] = [noise(), noise()];
			found += grid.ride([
				line(corners.map(([a, b]) => [a + east + noise() / 3, b + north + noise() / 3]))
			]).newKm;
		}
		const truth = blocks.size * 0.4;
		expect(blocks.size).toBeGreaterThan(80);
		expect(found / truth).toBeGreaterThan(0.85);
		expect(found / truth).toBeLessThan(1.05);
	});
});
