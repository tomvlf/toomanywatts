// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import { SPORTS, registerSports } from '$lib/shared-kernel/sports';
import {
	buildHeatmapLineIndex,
	createHeatmapLineBuilder,
	HEATMAP_LINE_BANDS,
	heatmapLineTransfers,
	lineBandForZoom,
	lineIndexBounds,
	lineBucketsForTile,
	mercator,
	simplifyIndices,
	type HeatmapLineIndex,
	type LineBand
} from './heatmap-lines';

const NO_GPS = registerSports({
	...SPORTS.ride,
	id: 'rowing',
	outdoorSensors: ['hr'],
	metrics: []
});
if (!NO_GPS.ok) throw Error(NO_GPS.error);

/** A straight east-west line of `n` fixes, about 8 m apart, near Brussels. */
const eastward = (n: number, lat = 50.85, lng = 4.35): number[] =>
	Array.from({ length: n }, (_, i) => [lat, lng + i * 0.000114]).flat();

const value = (result: ReturnType<typeof buildHeatmapLineIndex>): HeatmapLineIndex => {
	if (!result.ok) throw Error(result.error);
	return result.value;
};

/** Every stored point of a band back in absolute unit-square coordinates. */
const absolute = (band: LineBand): Array<[number, number]> => {
	const cells = 2 ** band.bucketZoom;
	return band.buckets.flatMap((bucket) =>
		Array.from({ length: bucket.coords.length / 2 }, (_, i): [number, number] => [
			(bucket.x + bucket.coords[i * 2]) / cells,
			(bucket.y + bucket.coords[i * 2 + 1]) / cells
		])
	);
};

describe('mercator', () => {
	it('maps the origin to the centre and clamps the poles', () => {
		expect(mercator(0, 0)).toEqual([0.5, 0.5]);
		expect(mercator(0, 180)[0]).toBe(1);
		expect(mercator(90, 0)[1]).toBeCloseTo(0, 6);
		expect(mercator(-90, 0)[1]).toBeCloseTo(1, 6);
	});
});

describe('simplifyIndices', () => {
	it('drops points within the tolerance and keeps a real corner', () => {
		const xs = [0, 1, 2, 3, 3, 3];
		const ys = [0, 0.01, 0, 0, 1, 2];
		expect(simplifyIndices(xs, ys, 0.1)).toEqual([0, 3, 5]);
	});

	it('keeps short lines whole', () => {
		expect(simplifyIndices([0], [0], 1)).toEqual([0]);
		expect(simplifyIndices([0, 1], [0, 1], 1)).toEqual([0, 1]);
	});
});

describe('buildHeatmapLineIndex', () => {
	it('simplifies a straight ride to its two ends in every band', () => {
		const index = value(buildHeatmapLineIndex({ sport: 'ride' }, [eastward(200)]));
		expect(index.fixes).toBe(200);
		expect(index.capped).toBe(false);
		expect(index.bands.map((band) => band.minZoom)).toEqual(
			HEATMAP_LINE_BANDS.map((b) => b.minZoom)
		);
		for (const band of index.bands) {
			const points = absolute(band);
			const [x0, y0] = mercator(50.85, 4.35);
			const [x1] = mercator(50.85, 4.35 + 199 * 0.000114);
			expect(Math.min(...points.map(([x]) => x))).toBeCloseTo(x0, 9);
			expect(Math.max(...points.map(([x]) => x))).toBeCloseTo(x1, 9);
			for (const [, y] of points) expect(y).toBeCloseTo(y0, 9);
		}
		// The deepest band splits the ~1.6 km line into pieces under half a bucket.
		const deepest = index.bands[index.bands.length - 1];
		expect(deepest.points).toBeGreaterThan(2);
		expect(deepest.points).toBeLessThan(40);
	});

	it('never bridges a gap: a non-finite fix or a new start begins a new line', () => {
		const line = eastward(10);
		const gapped = [...line.slice(0, 10), NaN, NaN, ...line.slice(10)];
		const index = value(buildHeatmapLineIndex({ sport: 'ride' }, [gapped]));
		expect(index.fixes).toBe(10);
		const band = index.bands[index.bands.length - 1];
		expect(band.buckets.reduce((sum, bucket) => sum + bucket.runs.length, 0)).toBe(2);

		const builder = createHeatmapLineBuilder({ sport: 'ride' });
		if (!builder.ok) throw Error(builder.error);
		builder.value.add(line, [0, 5]);
		const split = builder.value.finish();
		if (!split.ok) throw Error(split.error);
		const deepest = split.value.bands[split.value.bands.length - 1];
		expect(deepest.buckets.reduce((sum, bucket) => sum + bucket.runs.length, 0)).toBe(2);
	});

	it('continues one polyline across batches when no start is given', () => {
		const line = eastward(40);
		const builder = createHeatmapLineBuilder({ sport: 'ride' });
		if (!builder.ok) throw Error(builder.error);
		builder.value.add(line.slice(0, 40), [0]);
		builder.value.add(line.slice(40), []);
		const batched = builder.value.finish();
		const whole = buildHeatmapLineIndex({ sport: 'ride' }, [line]);
		expect(batched).toEqual(whole);
	});

	it('draws nothing for a single fix', () => {
		const index = value(buildHeatmapLineIndex({ sport: 'ride' }, [[50.85, 4.35]]));
		expect(index.fixes).toBe(1);
		expect(index.bands.every((band) => band.buckets.length === 0)).toBe(true);
	});

	it('stops a band at its point budget and says so', () => {
		const zigzag = Array.from({ length: 50 }, (_, i) => [
			50.85 + (i % 2) * 0.01,
			4.35 + i * 0.01
		]).flat();
		const index = value(
			buildHeatmapLineIndex({ sport: 'ride', maxBandPoints: 60 }, [zigzag, zigzag])
		);
		expect(index.capped).toBe(true);
		expect(index.bands.some((band) => band.capped)).toBe(true);
		for (const band of index.bands) expect(band.points).toBeLessThanOrEqual(60 + 100);
	});

	it('caps a single long leg at the emitted-point budget, not the simplified vertex count', () => {
		// Two fixes a world apart simplify to one leg that would emit tens of thousands of
		// pieces in the deepest band; the band must stop at its budget and say so.
		const jump = [50.85, 4.35, 0, 0];
		const index = value(buildHeatmapLineIndex({ sport: 'ride', maxBandPoints: 1000 }, [jump]));
		for (const band of index.bands) expect(band.points).toBeLessThanOrEqual(1000);
		expect(index.bands.some((band) => band.capped)).toBe(true);
	});

	it('rejects a sport without GPS instead of returning an empty index', () => {
		expect(createHeatmapLineBuilder({ sport: 'rowing', registry: NO_GPS.value })).toEqual({
			ok: false,
			error: 'This sport does not support GPS.'
		});
	});

	it('lists every buffer for a transfer', () => {
		const index = value(buildHeatmapLineIndex({ sport: 'ride' }, [eastward(20)]));
		const buckets = index.bands.reduce((sum, band) => sum + band.buckets.length, 0);
		expect(heatmapLineTransfers(index)).toHaveLength(buckets * 2);
	});
});

describe('tile lookup', () => {
	it('picks the band for a zoom, the last band past its range', () => {
		expect(lineBandForZoom(HEATMAP_LINE_BANDS, 5).minZoom).toBe(0);
		expect(lineBandForZoom(HEATMAP_LINE_BANDS, 11).minZoom).toBe(10);
		expect(lineBandForZoom(HEATMAP_LINE_BANDS, 14).minZoom).toBe(13);
		expect(lineBandForZoom(HEATMAP_LINE_BANDS, 20).minZoom).toBe(15);
	});

	it('reads the bucket under a deeper tile and one ring around it', () => {
		const band = HEATMAP_LINE_BANDS[3];
		// Zoom 17 tile (400, 800) sits in zoom 15 bucket (100, 200).
		const buckets = lineBucketsForTile(band, 17, 400, 800);
		expect(buckets).toHaveLength(9);
		expect(buckets).toContainEqual([100, 200]);
		expect(buckets).toContainEqual([99, 199]);
		expect(buckets).toContainEqual([101, 201]);
	});

	it('reads every bucket under a shallower tile, clamped to the world', () => {
		const band = HEATMAP_LINE_BANDS[0];
		// A zoom 4 tile covers 4 x 4 buckets of zoom 6; the ring adds one each side.
		expect(lineBucketsForTile(band, 4, 5, 5)).toHaveLength(36);
		expect(lineBucketsForTile(band, 0, 0, 0)).toHaveLength(64 * 64);
	});

	it('finds every piece of a line from the tiles it crosses', () => {
		const index = value(buildHeatmapLineIndex({ sport: 'ride' }, [eastward(400)]));
		const band = index.bands[2];
		const z = 14;
		const [x, y] = mercator(50.85, 4.35 + 200 * 0.000114);
		const tx = Math.floor(x * 2 ** z);
		const ty = Math.floor(y * 2 ** z);
		const wanted = new Set(lineBucketsForTile(band, z, tx, ty).map(([bx, by]) => `${bx}:${by}`));
		const read = band.buckets.filter((bucket) => wanted.has(`${bucket.x}:${bucket.y}`));
		expect(read.length).toBeGreaterThan(0);
	});
});

describe('lineIndexBounds', () => {
	it('returns the geographic box of every drawn line, or null for none', () => {
		const built = buildHeatmapLineIndex({ sport: 'ride' }, [eastward(100)]);
		if (!built.ok) throw Error(built.error);
		const bounds = lineIndexBounds(built.value);
		expect(bounds?.south).toBeCloseTo(50.85, 5);
		expect(bounds?.north).toBeCloseTo(50.85, 5);
		expect(bounds?.west).toBeCloseTo(4.35, 5);
		expect(bounds?.east).toBeCloseTo(4.35 + 99 * 0.000114, 5);
		const empty = buildHeatmapLineIndex({ sport: 'ride' }, []);
		if (!empty.ok) throw Error(empty.error);
		expect(lineIndexBounds(empty.value)).toBeNull();
	});
});
