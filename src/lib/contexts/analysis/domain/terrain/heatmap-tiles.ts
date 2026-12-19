// SPDX-License-Identifier: Apache-2.0
import {
	HEATMAP_TILE_SIZE,
	lineBandForZoom,
	lineBucketKey,
	lineBucketsForTile,
	type HeatmapLineIndex,
	type LineBand,
	type LineBucket
} from './heatmap-lines';

/**
 * Line heatmap tiles: each ride is drawn as a thin line into a per-pixel pass count, so a
 * road ridden often is counted often, then the counts become one colour from "fewer
 * activities" to "more activities". Pure, so the tile worker runs it and tests check it.
 */

/** Passes over one pixel at which the colour reaches "more activities". */
export const HEAT_SATURATION_PASSES = 20;

/** Red, green and blue, 0 to 255. */
export type Rgb = readonly [number, number, number];

/** The two ends of the ramp; the page reads them from the colour scheme. */
export type HeatColours = Readonly<{ low: Rgb; high: Rgb }>;

/** An index with its buckets looked up by key, ready to draw tiles from. */
export type PreparedLineIndex = Readonly<{
	bands: readonly Readonly<{ band: LineBand; buckets: ReadonlyMap<number, LineBucket> }>[];
}>;

/** Key each band's buckets once, so drawing a map tile looks them up instead of scanning. */
export function prepareLineIndex(index: Pick<HeatmapLineIndex, 'bands'>): PreparedLineIndex {
	return {
		bands: index.bands.map((band) => ({
			band,
			buckets: new Map(
				band.buckets.map((bucket) => [lineBucketKey(band.bucketZoom, bucket.x, bucket.y), bucket])
			)
		}))
	};
}

/** Line width in pixels per zoom: hairlines for a country, road width for a town. */
export function lineWidthForZoom(z: number): number {
	return z >= 13 ? 3 : z >= 9 ? 2 : 1;
}

/**
 * Pass counts of one tile: every run of every bucket around it, drawn one pixel per step
 * along its longer axis, so a segment counts each pixel it crosses once.
 */
export function lineTileDensity(
	prepared: PreparedLineIndex,
	z: number,
	x: number,
	y: number,
	size = HEATMAP_TILE_SIZE
): Float32Array {
	const density = new Float32Array(size * size);
	if (!prepared.bands.length) return density;
	const chosen = lineBandForZoom(
		prepared.bands.map((entry) => entry.band),
		z
	);
	const { band, buckets } = prepared.bands.find((entry) => entry.band === chosen)!;
	const cells = 2 ** band.bucketZoom;
	const scale = (size * 2 ** z) / cells;
	const originX = x * size;
	const originY = y * size;
	const width = lineWidthForZoom(z);
	const reach = Math.floor((width - 1) / 2);
	const plot = (px: number, py: number) => {
		if (px >= 0 && py >= 0 && px < size && py < size) density[py * size + px] += 1;
	};
	for (const [bx, by] of lineBucketsForTile(band, z, x, y)) {
		const bucket = buckets.get(lineBucketKey(band.bucketZoom, bx, by));
		if (!bucket) continue;
		const { coords, runs } = bucket;
		const points = coords.length / 2;
		for (let r = 0; r < runs.length; r++) {
			const first = runs[r];
			const end = r + 1 < runs.length ? runs[r + 1] : points;
			let ax = (bucket.x + coords[first * 2]) * scale - originX;
			let ay = (bucket.y + coords[first * 2 + 1]) * scale - originY;
			for (let i = first + 1; i < end; i++) {
				const bx2 = (bucket.x + coords[i * 2]) * scale - originX;
				const by2 = (bucket.y + coords[i * 2 + 1]) * scale - originY;
				const outside =
					(ax < -1 && bx2 < -1) ||
					(ay < -1 && by2 < -1) ||
					(ax > size && bx2 > size) ||
					(ay > size && by2 > size);
				if (!outside) {
					const dx = bx2 - ax;
					const dy = by2 - ay;
					const steps = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dy))));
					const across = Math.abs(dx) >= Math.abs(dy);
					for (let s = 0; s < steps; s++) {
						const px = Math.floor(ax + (dx * s) / steps);
						const py = Math.floor(ay + (dy * s) / steps);
						// The brush runs across the line: rows for a flat line, columns for a steep one.
						for (let k = -reach; k < width - reach; k++) {
							if (across) plot(px, py + k);
							else plot(px + k, py);
						}
					}
				}
				ax = bx2;
				ay = by2;
			}
		}
	}
	return density;
}

/**
 * Colour the pass counts: an untouched pixel stays transparent, one pass is the "fewer"
 * colour half see-through, and from `saturation` passes on it is the solid "more" colour.
 * The scale is logarithmic and the same on every tile, so neighbouring tiles agree.
 */
export function densityToRgba(
	density: Float32Array,
	colours: HeatColours,
	saturation = HEAT_SATURATION_PASSES
): Uint8ClampedArray<ArrayBuffer> {
	const rgba = new Uint8ClampedArray(density.length * 4);
	const top = Math.log1p(Math.max(1, saturation - 1));
	for (let i = 0; i < density.length; i++) {
		const passes = density[i];
		if (!passes) continue;
		const t = Math.min(1, Math.log1p(passes - 1) / top);
		rgba[i * 4] = colours.low[0] + (colours.high[0] - colours.low[0]) * t;
		rgba[i * 4 + 1] = colours.low[1] + (colours.high[1] - colours.low[1]) * t;
		rgba[i * 4 + 2] = colours.low[2] + (colours.high[2] - colours.low[2]) * t;
		rgba[i * 4 + 3] = 140 + 115 * t;
	}
	return rgba;
}

/** One finished tile as RGBA bytes, row by row. */
export function renderLineTile(
	prepared: PreparedLineIndex,
	z: number,
	x: number,
	y: number,
	colours: HeatColours,
	size = HEATMAP_TILE_SIZE
): Uint8ClampedArray<ArrayBuffer> {
	return densityToRgba(lineTileDensity(prepared, z, x, y, size), colours);
}

/**
 * Messages to the tile worker. `index` replaces the drawn index (its buffers move to the
 * worker), `colours` changes the ramp, and each `tile` gets one reply with the same id.
 */
export type HeatmapTileRequest =
	| Readonly<{ kind: 'index'; index: Pick<HeatmapLineIndex, 'bands'> }>
	| Readonly<{ kind: 'colours'; colours: HeatColours }>
	| Readonly<{ kind: 'tile'; id: number; z: number; x: number; y: number }>;

/** The worker's answer to one tile: its RGBA bytes, or null when it has nothing to draw. */
export type HeatmapTileReply = Readonly<{
	id: number;
	pixels: Uint8ClampedArray<ArrayBuffer> | null;
}>;

/** Draws heatmap tiles off the main thread for one sport's line index. */
export type HeatmapTileRenderer = Readonly<{
	/** RGBA bytes of one 256 px tile, or null when no ride crosses it. */
	tile(z: number, x: number, y: number): Promise<Uint8ClampedArray<ArrayBuffer> | null>;
	/** Redraw later tiles in new colours, after a colour scheme change. */
	setColours(colours: HeatColours): void;
	/** Stop the worker; open and later requests answer null. */
	close(): void;
}>;
