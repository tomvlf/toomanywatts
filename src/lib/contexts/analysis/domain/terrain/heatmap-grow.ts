// SPDX-License-Identifier: Apache-2.0
import type { Result } from '$lib/shared-kernel/types';
import { OVERVIEW_UNITS, type HeatmapOverview } from './heatmap-overview';
import type { Rgb } from './heatmap-tiles';

/**
 * Draws the heatmap page's roads as they were at one month. Every pass over a pixel is counted
 * and the count picks the colour; road that was new in the shown month gets a colour of its
 * own. One month further only adds that month's runs, so playing stays cheap. Pure, so the
 * worker runs it and tests check the pixels.
 */

/** The part of an overview that is drawn. */
export type GrowRoads = Pick<HeatmapOverview, 'coords' | 'starts' | 'fresh'>;

/** `heat` runs from ridden once to ridden often. */
export type GrowColours = Readonly<{ heat: readonly Rgb[]; fresh: Rgb }>;

/** What to draw, in picture pixels: `scale` is the width of the whole world. */
export type GrowFrame = Readonly<{
	/** World square coordinates of the top left corner. */
	left: number;
	top: number;
	scale: number;
	width: number;
	height: number;
	/** Picture pixels per CSS pixel; lines keep their width on the screen. */
	density: number;
	/** Runs before this one were ridden before the shown month. */
	known: number;
	/** Runs before this one are drawn. */
	shown: number;
}>;

/** Passes at which a road has the last colour. */
const MOST = 63;
/** Passes from which a road is drawn wider. */
const WIDE = 10;

/** Opaque RGBA as one little-endian number, how ImageData lies in memory. */
const pack = ([r, g, b]: Rgb) => ((255 << 24) | (b << 16) | (g << 8) | r) >>> 0;

/** One colour per number of passes: fast at first, slower later. */
function palette(heat: readonly Rgb[]): Uint32Array {
	const colours = new Uint32Array(MOST + 1);
	for (let passes = 1; passes <= MOST; passes++) {
		const t = (Math.log(passes) / Math.log(MOST)) * (heat.length - 1);
		const at = Math.min(Math.floor(t), Math.max(0, heat.length - 2));
		const [a, b] = [heat[at], heat[Math.min(at + 1, heat.length - 1)]];
		const mix = (i: 0 | 1 | 2) => Math.round(a[i] + (b[i] - a[i]) * (t - at));
		colours[passes] = pack([mix(0), mix(1), mix(2)]);
	}
	return colours;
}

/**
 * Hold one set of roads and draw frames of it. The returned pixels are reused by the next
 * frame, so copy them out first.
 */
export function createGrowDrawing(roads: GrowRoads, colours: GrowColours) {
	const { coords, starts, fresh } = roads;
	const heat = palette(colours.heat);
	const teal = pack(colours.fresh);
	let last: GrowFrame | null = null;
	let passes = new Uint16Array(0);
	/** Per pixel, one more than the last run of new road there; 0 without any. */
	let freshBy = new Uint32Array(0);
	let pixels = new Uint32Array(0);

	/**
	 * Count one run, a brush of pixels across the line at every step along it. This and `paint`
	 * run for every pixel of a picture, so they stay free of small objects.
	 */
	const add = (run: number, { left, top, scale, width, height, density }: GrowFrame) => {
		const isFresh = fresh[run] === 1;
		const core = Math.max(0, Math.round((1.4 * density - 1) / 2));
		const reach = isFresh ? Math.max(1, Math.round((2.6 * density - 1) / 2)) : core;
		const end = (run + 1 < starts.length ? starts[run + 1] : coords.length / 2) * 2;
		const zoom = scale / OVERVIEW_UNITS;
		const offX = left * scale;
		const offY = top * scale;
		let ax = coords[starts[run] * 2] * zoom - offX;
		let ay = coords[starts[run] * 2 + 1] * zoom - offY;
		let seenX = -1;
		let seenY = -1;
		for (let i = starts[run] * 2 + 2; i < end; i += 2) {
			const bx = coords[i] * zoom - offX;
			const by = coords[i + 1] * zoom - offY;
			const outside =
				(ax < -reach && bx < -reach) ||
				(ay < -reach && by < -reach) ||
				(ax > width + reach && bx > width + reach) ||
				(ay > height + reach && by > height + reach);
			if (!outside) {
				const dx = bx - ax;
				const dy = by - ay;
				const steps = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dy))));
				const flat = Math.abs(dx) >= Math.abs(dy);
				for (let s = 0; s < steps; s++) {
					const x = Math.floor(ax + (dx * s) / steps);
					const y = Math.floor(ay + (dy * s) / steps);
					// Zoomed out, many points share a pixel: one ride still counts it once.
					if (x === seenX && y === seenY) continue;
					seenX = x;
					seenY = y;
					for (let k = -reach; k <= reach; k++) {
						const qx = flat ? x : x + k;
						const qy = flat ? y + k : y;
						if (qx < 0 || qy < 0 || qx >= width || qy >= height) continue;
						const at = qy * width + qx;
						if (k >= -core && k <= core && passes[at] < 65_535) passes[at]++;
						if (isFresh) freshBy[at] = run + 1;
					}
				}
			}
			ax = bx;
			ay = by;
		}
	};

	/** Turn the counts into colours; roads ridden often spread one pixel to their sides. */
	const paint = ({ known, width, height }: GrowFrame) => {
		const size = width * height;
		for (let at = 0; at < size; at++) {
			const count = passes[at];
			pixels[at] = freshBy[at] > known ? teal : count ? heat[count > MOST ? MOST : count] : 0;
		}
		const isQuiet = (at: number) => passes[at] < WIDE && freshBy[at] <= known;
		for (let at = 0; at < size; at++) {
			if (passes[at] < WIDE || freshBy[at] > known) continue;
			const colour = pixels[at];
			const x = at % width;
			if (x > 0 && isQuiet(at - 1)) pixels[at - 1] = colour;
			if (x < width - 1 && isQuiet(at + 1)) pixels[at + 1] = colour;
			if (at >= width && isQuiet(at - width)) pixels[at - width] = colour;
			if (at < size - width && isQuiet(at + width)) pixels[at + width] = colour;
		}
		return new Uint8ClampedArray(pixels.buffer);
	};

	return {
		draw(frame: GrowFrame): Uint8ClampedArray<ArrayBuffer> {
			const size = frame.width * frame.height;
			const sameView =
				last !== null &&
				last.left === frame.left &&
				last.top === frame.top &&
				last.scale === frame.scale &&
				last.width === frame.width &&
				last.height === frame.height &&
				last.density === frame.density;
			if (passes.length !== size) {
				passes = new Uint16Array(size);
				freshBy = new Uint32Array(size);
				pixels = new Uint32Array(size);
			} else if (!sameView || last!.shown > frame.shown) {
				passes.fill(0);
				freshBy.fill(0);
			}
			const from = sameView && last!.shown <= frame.shown ? last!.shown : 0;
			for (let run = from; run < Math.min(frame.shown, starts.length); run++) add(run, frame);
			last = frame;
			return paint(frame);
		}
	};
}

/** The buffers of the drawn part, to move to the worker instead of copying them. */
export function growTransfers(roads: GrowRoads): ArrayBuffer[] {
	return [roads.coords.buffer, roads.starts.buffer, roads.fresh.buffer];
}

/** Messages to the drawing worker: roads to draw from now on, and one reply per frame. */
export type GrowRequest =
	| Readonly<{ kind: 'roads'; roads: GrowRoads; colours: GrowColours }>
	| Readonly<{ kind: 'frame'; id: number; frame: GrowFrame }>;
export type GrowReply = Readonly<{ id: number; picture: Result<ImageBitmap> }>;

/** Draws roads off the main thread. */
export type GrowRenderer = Readonly<{
	/** Draw these roads from now on. Their buffers move away: do not use them afterwards. */
	setRoads(roads: GrowRoads, colours: GrowColours): void;
	/** The finished picture, or why there is none. */
	draw(frame: GrowFrame): Promise<Result<ImageBitmap>>;
	/** Stop the worker; open and later requests answer with an error. */
	close(): void;
}>;
