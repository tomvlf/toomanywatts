// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import { mercator } from './heatmap-lines';
import {
	createHeatmapOverviewBuilder,
	heatmapDetailId,
	heatmapMapsTransfers,
	heatmapOverviewId,
	OVERVIEW_UNITS,
	type OverviewActivity
} from './heatmap-overview';

/** An east-west road of `metres`, a fix every 10 m, as lat,lng pairs. */
const road = (metres: number, lat = 50.85, lng = 4.35) =>
	Array.from({ length: metres / 10 + 1 }, (_, i) => [lat, lng + i * 0.0001425]).flat();
const JAN = 2024 * 12;

function buildMaps(
	activities: OverviewActivity[],
	limits: { maxPoints?: number; maxDetailPoints?: number } = {}
) {
	const builder = createHeatmapOverviewBuilder({ sport: 'ride', ...limits });
	if (!builder.ok) throw Error(builder.error);
	for (const activity of activities) {
		const added = builder.value.add(activity);
		if (!added.ok) throw Error(added.error);
	}
	return builder.value.finish();
}
const build = (activities: OverviewActivity[], maxPoints?: number) =>
	buildMaps(activities, { maxPoints }).overview;

describe('heatmap overview', () => {
	it('files roads under their month and keeps empty months', () => {
		const overview = build([
			{ month: JAN, lines: [road(5000)] },
			{ month: JAN, lines: [road(5000)] },
			{ month: JAN + 3, lines: [road(2000, 50.9)] }
		]);
		expect(overview).toMatchObject({ firstMonth: JAN, months: 4, capped: false });
		expect([...overview.ends]).toEqual([2, 2, 2, 3]);
		expect([...overview.fresh]).toEqual([1, 0, 1]);
		expect([...overview.gainKm].map((km) => Math.round(km * 10) / 10)).toEqual([5, 0, 0, 2]);
	});

	it('stores a straight road as its two ends, to a few centimetres', () => {
		const { coords, starts } = build([{ month: JAN, lines: [road(5000)] }]);
		expect([...starts]).toEqual([0]);
		expect(coords).toHaveLength(4);
		const [x, y] = mercator(50.85, 4.35);
		expect(coords[0] / OVERVIEW_UNITS).toBeCloseTo(x, 8);
		expect(coords[1] / OVERVIEW_UNITS).toBeCloseTo(y, 8);
	});

	it('draws undated activities last and in no month, with the road only they cover', () => {
		const overview = build([
			{ month: JAN, lines: [road(5000)] },
			{ month: null, lines: [road(5000)] },
			{ month: null, lines: [road(3000, 50.9)] }
		]);
		expect([...overview.ends]).toEqual([1]);
		expect(overview.starts).toHaveLength(3);
		expect([...overview.fresh]).toEqual([1, 0, 0]);
		expect(overview.undated.activities).toBe(2);
		expect(overview.undated.km).toBeCloseTo(3, 1);
		expect([...overview.gainKm][0]).toBeCloseTo(5, 1);
	});

	it('has no first month when nothing is dated', () => {
		expect(build([{ month: null, lines: [road(1000)] }])).toMatchObject({
			firstMonth: null,
			months: 0
		});
	});

	it('refuses activities out of order: what is new depends on what came before', () => {
		const builder = createHeatmapOverviewBuilder({ sport: 'ride' });
		if (!builder.ok) throw Error(builder.error);
		const { add } = builder.value;
		expect(add({ month: JAN + 1, lines: [road(1000)] }).ok).toBe(true);
		expect(add({ month: JAN, lines: [road(1000)] }).ok).toBe(false);
		expect(add({ month: null, lines: [road(1000)] }).ok).toBe(true);
		expect(add({ month: JAN + 2, lines: [road(1000)] }).ok).toBe(false);
	});

	it('opens where most activities start, not on the holiday, and still knows everything', () => {
		const overview = build([
			...Array.from({ length: 6 }, (_, i) => ({
				month: JAN + i,
				lines: [road(20_000, 50.85 + i * 0.01)]
			})),
			...Array.from({ length: 4 }, () => ({ month: JAN + 7, lines: [road(60_000, 39.7, 3)] }))
		]);
		const [west, north] = mercator(50.95, 4.3);
		const [east, south] = mercator(50.8, 4.7);
		const { home, all } = overview;
		if (!home || !all) throw Error('nothing drawn');
		expect(home.west).toBeGreaterThan(west);
		expect(home.east).toBeLessThan(east);
		expect(home.north).toBeGreaterThan(north);
		expect(home.south).toBeLessThan(south);
		expect(all.south).toBeGreaterThan(south);
		expect(all.west).toBeLessThan(home.west);
	});

	it('lets the newest place win a tie, for a rider who moved', () => {
		const { home } = build([
			{ month: JAN, lines: [road(5000)] },
			{ month: JAN + 1, lines: [road(5000, 39.7, 3)] }
		]);
		expect(home?.north).toBeGreaterThan(mercator(45, 3)[1]);
	});

	it('is empty without a readable line, never a fake one', () => {
		const overview = build([
			{ month: JAN, lines: [] },
			{
				month: JAN,
				lines: [
					[50.85, 4.35],
					[Number.NaN, 4.35, 50.85, 4.35]
				]
			}
		]);
		expect(overview).toMatchObject({ firstMonth: null, months: 0, home: null, all: null });
		expect(overview.starts).toHaveLength(0);
	});

	it('ends a line at an unreadable fix instead of bridging it', () => {
		const line = road(400);
		line.splice(40, 2, Number.NaN, Number.NaN);
		expect(build([{ month: JAN, lines: [line] }]).starts).toHaveLength(2);
	});

	it('says when the point budget leaves lines out, and still counts their road', () => {
		const overview = build(
			[
				{ month: JAN, lines: [road(1000)] },
				{ month: JAN + 1, lines: [road(1000, 50.9)] }
			],
			2
		);
		expect(overview.capped).toBe(true);
		expect([...overview.ends]).toEqual([1, 1]);
		expect(overview.gainKm[1]).toBeCloseTo(1, 1);
	});

	it('refuses a sport without GPS', () => {
		expect(createHeatmapOverviewBuilder({ sport: 'swim' }).ok).toBe(false);
		expect(createHeatmapOverviewBuilder({ sport: 'all' }).ok).toBe(true);
	});

	it('hands over every buffer once', () => {
		const maps = buildMaps([{ month: JAN, lines: [road(1000)] }]);
		expect(maps.details).toHaveLength(1);
		expect(new Set(heatmapMapsTransfers(maps)).size).toBe(10);
	});

	it('gives the same runs again as street detail, in more points and under the same months', () => {
		// 1 km on a road that swings 8 m to both sides: straight from afar, not in the street.
		const winding = road(1000).map((v, i) => (i % 2 ? v : v + Math.sin(i / 6) * 0.00007));
		const { overview, details } = buildMaps([
			{ month: JAN, lines: [winding] },
			{ month: JAN + 2, lines: [winding] },
			{ month: null, lines: [winding] }
		]);
		expect([...overview.pieces]).toEqual([details[0].piece]);
		expect(overview.coords).toHaveLength(3 * 4);
		expect(details[0].coords.length).toBeGreaterThan(3 * 20);
		expect([...details[0].fresh]).toEqual([1, 0, 0]);
		expect([...details[0].ends]).toEqual([1, 1, 2]);
	});

	it('keeps every road when the exact points run out, only less exactly', () => {
		const winding = road(1000).map((v, i) => (i % 2 ? v : v + Math.sin(i / 6) * 0.00007));
		const activities = [
			{ month: JAN, lines: [winding] },
			{ month: JAN, lines: [winding] }
		];
		const { details, overview } = buildMaps(activities, { maxDetailPoints: 3 });
		expect(details[0].starts).toHaveLength(2);
		expect(details[0].coords.length / 2 - details[0].starts[1]).toBe(2);
		expect(overview.capped).toBe(false);
	});

	it('files detail under its overview, so a new input or version misses', () => {
		expect(heatmapDetailId(heatmapOverviewId('ride', 'abc'), 7)).toBe('detail:v2:ride:abc:7');
	});
});
