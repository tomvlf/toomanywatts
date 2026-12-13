// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import { SPORTS, registerSports } from '$lib/shared-kernel/sports';
import {
	aggregateHeatmap,
	createHeatmapAggregate,
	heatmapCacheId,
	heatmapInputHash,
	HEATMAP_RESOLUTIONS,
	MAX_HEATMAP_POINTS,
	type HeatPoint
} from './heatmap';

const point = (lat: number, lng: number, speedMps: number | null = null): HeatPoint => ({
	lat,
	lng,
	speedMps
});

/** A sport with sensors but no GPS: honest rejection, not an empty fake heatmap. */
const NO_GPS = registerSports({
	...SPORTS.ride,
	id: 'rowing',
	outdoorSensors: ['hr'],
	metrics: []
});
if (!NO_GPS.ok) throw Error(NO_GPS.error);

describe('aggregateHeatmap', () => {
	it('counts fixes into the resolution-sized cells with their geographic bounds', () => {
		const result = aggregateHeatmap(
			{ sport: 'ride', resolution: 0.01 },
			[point(0.005, 0.005), point(0.009, 0.009), point(0.015, 0.005)]
		);
		if (!result.ok) throw Error(result.error);
		expect(result.value.total).toBe(3);
		expect(result.value.capped).toBe(false);
		expect(result.value.cells).toEqual([
			{
				gridKey: '0:0',
				count: 2,
				avgSpeed: null,
				bounds: { south: 0, west: 0, north: 0.01, east: 0.01 }
			},
			{
				gridKey: '1:0',
				count: 1,
				avgSpeed: null,
				bounds: { south: 0.01, west: 0, north: 0.02, east: 0.01 }
			}
		]);
	});

	it('separates cells across the equator and antimeridian with floored cell numbers', () => {
		const result = aggregateHeatmap(
			{ sport: 'ride', resolution: 0.02 },
			[point(-0.001, -0.001), point(0.001, 0.001), point(0.05, 179.995)]
		);
		if (!result.ok) throw Error(result.error);
		expect(result.value.cells.map((cell) => cell.gridKey)).toEqual([
			'-1:-1',
			'0:0',
			'2:8999'
		]);
		expect(result.value.cells[0].bounds).toEqual({
			south: -0.02,
			west: -0.02,
			north: 0,
			east: 0
		});
	});

	it('averages only measured speeds and keeps unmeasured cells null, never zero', () => {
		const result = aggregateHeatmap(
			{ sport: 'ride', resolution: 0.04 },
			[point(0, 0, 3), point(0.001, 0, 5), point(0.002, 0, null), point(1, 1)]
		);
		if (!result.ok) throw Error(result.error);
		const here = result.value.cells.find((cell) => cell.gridKey === '0:0');
		const away = result.value.cells.find((cell) => cell.gridKey === '25:25');
		expect(here?.avgSpeed).toBe(4);
		expect(away?.avgSpeed).toBeNull();
	});

	it('aggregates every offered resolution without changing the fix counts', () => {
		for (const resolution of HEATMAP_RESOLUTIONS) {
			const result = aggregateHeatmap(
				{ sport: 'run', resolution },
				[point(0.001, 0.001), point(0.001, 0.001)]
			);
			if (!result.ok) throw Error(result.error);
			expect(result.value.total).toBe(2);
			expect(result.value.cells[0].count).toBe(2);
		}
	});

	it('returns an honest empty heatmap for an empty point stream, not an error', () => {
		const result = aggregateHeatmap({ sport: 'ride', resolution: 0.02 }, []);
		expect(result).toEqual({ ok: true, value: { cells: [], total: 0, capped: false } });
	});

	it('skips non-finite coordinates as gaps instead of counting or inventing cells', () => {
		const result = aggregateHeatmap(
			{ sport: 'ride', resolution: 0.02 },
			[point(Number.NaN, 0), point(0, Number.POSITIVE_INFINITY), point(0, 0)]
		);
		if (!result.ok) throw Error(result.error);
		expect(result.value.total).toBe(1);
		expect(result.value.cells).toHaveLength(1);
	});

	it('rejects unknown sports and sports without a GPS sensor', () => {
		expect(aggregateHeatmap({ sport: 'swim', resolution: 0.02 }, [point(0, 0)])).toEqual({
			ok: false,
			error: expect.any(String)
		});
		expect(
			aggregateHeatmap(
				{ sport: 'rowing', resolution: 0.02, registry: NO_GPS.value },
				[point(0, 0)]
			)
		).toEqual({ ok: false, error: 'This sport does not support GPS.' });
	});

	it('stops counting at the fix cap and reports it instead of pretending completeness', () => {
		const aggregate = createHeatmapAggregate({ sport: 'ride', resolution: 0.01 });
		if (!aggregate.ok) throw Error(aggregate.error);
		const cap = aggregate.value;
		const stream = Array.from(
			{ length: MAX_HEATMAP_POINTS + 10 },
			(_, i) => point(i * 0.000001, 0)
		);
		for (let i = 0; i < stream.length; i += 10_000) cap.add(stream.slice(i, i + 10_000));
		const result = cap.finish();
		if (!result.ok) throw Error(result.error);
		expect(result.value.capped).toBe(true);
		expect(result.value.total).toBe(MAX_HEATMAP_POINTS);
	});

	it('aggregates streamed batches to the same cells as one full pass', () => {
		const stream = Array.from({ length: 500 }, (_, i) => point(i * 0.001, i * 0.002, i));
		const batched = createHeatmapAggregate({ sport: 'ride', resolution: 0.01 });
		if (!batched.ok) throw Error(batched.error);
		for (let i = 0; i < stream.length; i += 64) batched.value.add(stream.slice(i, i + 64));
		const oneShot = aggregateHeatmap({ sport: 'ride', resolution: 0.01 }, stream);
		if (!oneShot.ok) throw Error(oneShot.error);
		expect(batched.value.finish()).toEqual(oneShot);
	});
});

describe('heatmapInputHash', () => {
	it('hashes the sorted id and point-count pairs, independent of read order', () => {
		expect(heatmapInputHash([{ id: 'a', points: 2 }, { id: 'b', points: 3 }])).toBe('d615e331');
		expect(heatmapInputHash([{ id: 'b', points: 3 }, { id: 'a', points: 2 }])).toBe('d615e331');
	});

	it('changes when a track is added or a track grows', () => {
		const base = heatmapInputHash([{ id: 'a', points: 2 }]);
		expect(heatmapInputHash([{ id: 'a', points: 3 }])).not.toBe(base);
		expect(
			heatmapInputHash([
				{ id: 'a', points: 2 },
				{ id: 'new', points: 0 }
			])
		).not.toBe(base);
	});

	it('builds the cache id from selection and input hash', () => {
		expect(heatmapCacheId({ sport: 'ride', resolution: 0.01 }, 'd615e331')).toBe(
			'0.01:ride:d615e331'
		);
	});
});
