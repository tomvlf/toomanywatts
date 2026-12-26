// SPDX-License-Identifier: Apache-2.0
import type { Result } from '$lib/shared-kernel/types';
import {
	DETAIL_SCALE,
	PIECE_STEPS,
	PIECE_WIDTH,
	pieceCorner,
	piecesIn,
	type HeatmapDetail
} from './heatmap-detail';
import { OVERVIEW_UNITS, type HeatmapOverview } from './heatmap-overview';

/**
 * Draws the heatmap page's roads as they were at one month. Every pass over a pixel is counted
 * and the count picks the colour; road that was new in the shown month gets a colour of its
 * own. One month further only adds that month's runs, so playing stays cheap. Zoomed in, each
 * piece of the world that has its street detail is drawn from that, and the others from the
 * overview until theirs arrives. Pure, so the worker runs it and tests check the pixels.
 */

/** Red, green and blue, 0 to 255. */
export type Rgb = readonly [number, number, number];

/** The part of an overview that is drawn. */
export type GrowRoads = Pick<HeatmapOverview, 'coords' | 'starts' | 'fresh' | 'ends' | 'pieces'>;

/** `heat` runs from ridden once to ridden often. */
export type GrowColours = Readonly<{ heat: readonly Rgb[]; fresh: Rgb }>;

/** What to draw, in picture pixels: `scale` is the width of the whole world. */
export type GrowFrame = Readonly<{
	/** World square coordinates of the top left corner. */
	left: number;
	/** The same for the top edge. */
	top: number;
	/** How wide the whole world would be, in pixels. */
	scale: number;
	/** The width of the picture, in pixels. */
	width: number;
	/** The height of the picture, in pixels. */
	height: number;
	/** Picture pixels per CSS pixel; lines keep their width on the screen. */
	density: number;
	/** Months of the overview before the shown one: what was new in them is new no more. */
	known: number;
	/** Months that are drawn; one more than there are adds the activities without a date. */
	shown: number;
}>;

/** Passes at which a road has the last colour. */
const MOST = 63;
/** Passes from which a road is drawn wider. */
const WIDE = 10;
/** A line in CSS pixels; street by street it grows to the width of a road, in metres. */
const LINE_PX = 1.4;
/** The width of a real road, in metres. */
const ROAD_M = 6;
/** New road is this much wider, in CSS pixels. */
const FRESH_PX = 1.2;
/** The distance around the world at its widest, in metres. */
const EQUATOR_M = 40_030_229;

/** Opaque RGBA as one little-endian number, how ImageData lies in memory. */
const pack = ([r, g, b]: Rgb) => ((255 << 24) | (b << 16) | (g << 8) | r) >>> 0;

/** One colour per number of passes: fast at first, slower later. */
function palette(heat: readonly Rgb[]): Uint32Array {
	const colours = new Uint32Array(MOST + 1);
	for (let passes = 1; passes <= MOST; passes++) {
		const t = (Math.log(passes) / Math.log(MOST)) * (heat.length - 1);
		const at = Math.min(Math.floor(t), Math.max(0, heat.length - 2));
		const [a, b] = [heat[at], heat[Math.min(at + 1, heat.length - 1)]];
		/** Mixes the red, green or blue of two neighbouring colours. */
		const mix = (i: 0 | 1 | 2) => Math.round(a[i] + (b[i] - a[i]) * (t - at));
		colours[passes] = pack([mix(0), mix(1), mix(2)]);
	}
	return colours;
}

/** Roads that are drawn in the same way: the whole overview, or one piece of street detail. */
type Source = Readonly<{
	/** The points of all lines, x and y in turn. */
	coords: Int32Array | Uint16Array;
	/** Where each line begins. */
	starts: Uint32Array;
	/** Which lines are new road. */
	fresh: Uint8Array;
	/** How many lines there are up to each month. */
	ends: Uint32Array;
	/** World square per step of a coordinate, and where they count from. */
	step: number;
	/** The left edge of the roads. */
	x: number;
	/** The top edge of the roads. */
	y: number;
}>;
/** The part of the picture one source fills, in pixels; the right and bottom edge are outside. */
type Clip = Readonly<{ x0: number; y0: number; x1: number; y1: number }>;

/**
 * Hold one set of roads and draw frames of it. The returned pixels are reused by the next
 * frame, so copy them out first.
 */
export function createGrowDrawing(roads: GrowRoads, colours: GrowColours) {
	const overview: Source = { ...roads, step: 1 / OVERVIEW_UNITS, x: 0, y: 0 };
	const listed = new Set(roads.pieces);
	const details = new Map<number, Source>();
	const heat = palette(colours.heat);
	const teal = pack(colours.fresh);
	let last: GrowFrame | null = null;
	let passes = new Uint16Array(0);
	/** Per pixel, the last month that brought new road there, counted from 1; 0 without any. */
	let freshBy = new Uint16Array(0);
	let pixels = new Uint32Array(0);
	/** Per pixel, the last run that passed it; only wide lines need it, as they meet themselves. */
	let passedBy = new Uint32Array(0);
	let runsDrawn = 0;

	/** The source and its part of the picture for everything in this frame. */
	const parts = (frame: GrowFrame): { source: Source; clip: Clip }[] => {
		const { left, top, scale, width, height, density } = frame;
		if (scale / density < DETAIL_SCALE)
			return [{ source: overview, clip: { x0: 0, y0: 0, x1: width, y1: height } }];
		const box = { west: left, north: top, east: left + width / scale, south: top + height / scale };
		/** The pixel at a place on the map, kept within the picture. */
		const pixel = (at: number, from: number, size: number) =>
			Math.min(size, Math.max(0, Math.floor((at - from) * scale)));
		return piecesIn(box)
			.filter((piece) => listed.has(piece))
			.map((piece) => {
				const { x, y } = pieceCorner(piece);
				return {
					source: details.get(piece) ?? overview,
					clip: {
						x0: pixel(x, left, width),
						y0: pixel(y, top, height),
						x1: pixel(x + PIECE_WIDTH, left, width),
						y1: pixel(y + PIECE_WIDTH, top, height)
					}
				};
			});
	};

	/**
	 * Count one run, a brush of pixels across the line at every step along it. This and `paint`
	 * run for every pixel of a picture, so they stay free of small objects.
	 */
	const add = (
		source: Source,
		clip: Clip,
		run: number,
		month: number,
		frame: GrowFrame,
		line: number
	) => {
		const { coords, starts, fresh } = source;
		const { x0, y0, x1, y1 } = clip;
		const { scale, width, density } = frame;
		const isFresh = fresh[run] === 1;
		const core = Math.max(0, Math.round((line - 1) / 2));
		const reach = isFresh ? Math.max(1, Math.round((line + FRESH_PX * density - 1) / 2)) : core;
		const isWide = core > 1;
		if (isWide && passedBy.length !== passes.length) passedBy = new Uint32Array(passes.length);
		const id = ++runsDrawn;
		const end = (run + 1 < starts.length ? starts[run + 1] : coords.length / 2) * 2;
		const zoom = scale * source.step;
		const offX = (frame.left - source.x) * scale;
		const offY = (frame.top - source.y) * scale;
		let ax = coords[starts[run] * 2] * zoom - offX;
		let ay = coords[starts[run] * 2 + 1] * zoom - offY;
		let seenX = -1;
		let seenY = -1;
		for (let i = starts[run] * 2 + 2; i < end; i += 2) {
			const bx = coords[i] * zoom - offX;
			const by = coords[i + 1] * zoom - offY;
			const outside =
				(ax < x0 - reach && bx < x0 - reach) ||
				(ay < y0 - reach && by < y0 - reach) ||
				(ax > x1 + reach && bx > x1 + reach) ||
				(ay > y1 + reach && by > y1 + reach);
			if (!outside && isWide) {
				// A band round the leg, its ends round, so legs join without a notch.
				const dx = bx - ax;
				const dy = by - ay;
				const length2 = dx * dx + dy * dy || 1;
				const near = (core + 0.5) * (core + 0.5);
				const far = (reach + 0.5) * (reach + 0.5);
				const left = Math.max(x0, Math.floor(Math.min(ax, bx) - reach));
				const right = Math.min(x1 - 1, Math.floor(Math.max(ax, bx) + reach));
				const bottom = Math.min(y1 - 1, Math.floor(Math.max(ay, by) + reach));
				// Per row only the pixels of the band, however long the leg is.
				const lean = dy === 0 ? 0 : dx / dy;
				const half = dy === 0 ? Infinity : ((reach + 1) * Math.sqrt(length2)) / Math.abs(dy);
				for (let y = Math.max(y0, Math.floor(Math.min(ay, by) - reach)); y <= bottom; y++) {
					const py = y + 0.5 - ay;
					const centre = ax + py * lean;
					const to = Math.min(right, Math.ceil(centre + half));
					for (let x = Math.max(left, Math.floor(centre - half)); x <= to; x++) {
						const px = x + 0.5 - ax;
						let t = (px * dx + py * dy) / length2;
						t = t < 0 ? 0 : t > 1 ? 1 : t;
						const qx = px - t * dx;
						const qy = py - t * dy;
						const away = qx * qx + qy * qy;
						if (away > far) continue;
						const at = y * width + x;
						if (isFresh) freshBy[at] = month;
						if (away > near || passedBy[at] === id) continue;
						passedBy[at] = id;
						if (passes[at] < 65_535) passes[at]++;
					}
				}
			} else if (!outside) {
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
						if (qx < x0 || qy < y0 || qx >= x1 || qy >= y1) continue;
						const at = qy * width + qx;
						if (k >= -core && k <= core && passes[at] < 65_535) passes[at]++;
						if (isFresh) freshBy[at] = month;
					}
				}
			}
			ax = bx;
			ay = by;
		}
	};
	/** How wide a line is in picture pixels: a road's width once that is more than a thin line. */
	const lineWidth = ({ top, scale, height, density }: GrowFrame) => {
		const worldM = EQUATOR_M / Math.cosh(Math.PI * (1 - 2 * (top + height / 2 / scale)));
		return Math.max(LINE_PX * density, (ROAD_M * scale) / worldM);
	};
	/** Runs of a source up to and including a month, counted from 1; one more adds the undated. */
	const upTo = ({ ends, starts }: Source, month: number) =>
		month <= 0 ? 0 : month > ends.length ? starts.length : ends[month - 1];

	/** Turn the counts into colours; roads ridden often spread one pixel to their sides. */
	const paint = ({ known, width, height }: GrowFrame) => {
		const size = width * height;
		for (let at = 0; at < size; at++) {
			const count = passes[at];
			pixels[at] = freshBy[at] > known ? teal : count ? heat[count > MOST ? MOST : count] : 0;
		}
		/**
		 * True for a road ridden only a few times and not new; a busier road may be drawn wider over
		 * it.
		 */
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
		/** Draw a piece from its street detail from now on. */
		setDetail({ piece, ...lines }: HeatmapDetail): void {
			const step = PIECE_WIDTH / PIECE_STEPS;
			details.set(piece, { ...lines, step, ...pieceCorner(piece) });
			last = null;
		},
		/** Draws one picture of the map. */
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
				freshBy = new Uint16Array(size);
				pixels = new Uint32Array(size);
			} else if (!sameView || last!.shown > frame.shown) {
				passes.fill(0);
				freshBy.fill(0);
			}
			const from = sameView && last!.shown <= frame.shown ? last!.shown : 0;
			const line = lineWidth(frame);
			for (const { source, clip } of parts(frame))
				for (let month = from + 1; month <= Math.min(frame.shown, roads.ends.length + 1); month++) {
					const end = upTo(source, month);
					for (let run = upTo(source, month - 1); run < end; run++)
						add(source, clip, run, month, frame, line);
				}
			last = frame;
			return paint(frame);
		}
	};
}

/** The buffers of the drawn part, to move to the worker instead of copying them. */
export function growTransfers(roads: GrowRoads): ArrayBuffer[] {
	return [roads.coords, roads.starts, roads.fresh, roads.ends].map((values) => values.buffer);
}

/** The buffers of a piece, to move them as well. */
export const detailTransfers = (detail: HeatmapDetail): ArrayBuffer[] =>
	[detail.coords, detail.starts, detail.fresh, detail.ends].map((values) => values.buffer);

/**
 * Messages to the drawing worker: roads to draw from now on, street detail for them, and
 * frames, which get one reply each.
 */
export type GrowRequest =
	/** Here are the roads to draw. */
	| Readonly<{ kind: 'roads'; roads: GrowRoads; colours: GrowColours }>
	/** Here is more detail for one piece. */
	| Readonly<{ kind: 'detail'; detail: HeatmapDetail }>
	/** Draw this part of the map. */
	| Readonly<{ kind: 'frame'; id: number; frame: GrowFrame }>;
/** The finished picture, with the number of its question. */
export type GrowReply = Readonly<{ id: number; picture: Result<ImageBitmap> }>;

/** Draws roads off the main thread. */
export type GrowRenderer = Readonly<{
	/** Draw these roads from now on. Their buffers move away: do not use them afterwards. */
	setRoads(roads: GrowRoads, colours: GrowColours): void;
	/** Street detail for the roads set last; its buffers move away too. */
	setDetail(detail: HeatmapDetail): void;
	/** The finished picture, or why there is none. */
	draw(frame: GrowFrame): Promise<Result<ImageBitmap>>;
	/** Stop the worker; open and later requests answer with an error. */
	close(): void;
}>;
