// SPDX-License-Identifier: Apache-2.0
/**
 * @file Draws the route of an activity and the land around it.
 */

import type { Land, TimeSpan } from '../../application/queries/activity-streams';
import type { RoutePlane } from '../../application/queries/route-spans';
import type { Pad } from './sheet-chart';
import { bucketAt, type SheetSeries } from './sheet-series';
import { messages } from '../messages';

/** What the route's colour can say. */
export type RouteColor = 'grade' | 'power' | 'hr' | 'speed';

/** The key beside the choices: a swatch token and its text; only the ends of a ramp have one. */
export const colorKey = (color: RouteColor): readonly (readonly [string, `--${string}`])[] => {
	const m = messages();
	if (color === 'grade')
		return [
			[m.key_under_3, '--color-sheet-grade-1'],
			[m.key_3_to_6, '--color-sheet-grade-2'],
			[m.key_6_to_9, '--color-sheet-grade-3'],
			[m.key_over_9, '--color-sheet-grade-4']
		];
	const [low, high] = {
		power: [m.legend_easy, m.legend_hard],
		hr: [m.legend_low, m.legend_high],
		speed: [m.legend_slow, m.legend_fast]
	}[color];
	return [
		[low, '--color-sheet-ramp-1'],
		['', '--color-sheet-ramp-2'],
		['', '--color-sheet-ramp-3'],
		['', '--color-sheet-ramp-4'],
		[high, '--color-sheet-ramp-5']
	];
};

/** The names of the map's colors in the app's style. */
export const MAP_COLORS = {
	ink: '--color-text',
	muted: '--color-muted',
	ghost: '--color-sheet-ghost',
	casing: '--color-sheet-casing',
	contour: '--color-sheet-contour',
	grade1: '--color-sheet-grade-1',
	grade2: '--color-sheet-grade-2',
	grade3: '--color-sheet-grade-3',
	grade4: '--color-sheet-grade-4',
	ramp1: '--color-sheet-ramp-1',
	ramp2: '--color-sheet-ramp-2',
	ramp3: '--color-sheet-ramp-3',
	ramp4: '--color-sheet-ramp-4',
	ramp5: '--color-sheet-ramp-5',
	land1: '--color-sheet-land-1',
	land2: '--color-sheet-land-2',
	land3: '--color-sheet-land-3',
	land4: '--color-sheet-land-4',
	land5: '--color-sheet-land-5',
	wash: '--color-sheet-tile-wash'
} as const;
/** The colors of the map, ready to use. */
export type MapColors = Readonly<Record<keyof typeof MAP_COLORS, string>>;
/** The name of one color. */
type Swatch = keyof MapColors;

/** Readings outside these shares of the ride take the end colours: one spike is not the scale. */
const TRIM = 0.02;

/** The colour of each bucket. A bucket without the reading is grey, never a guess. */
export function routeSwatches(series: SheetSeries, color: RouteColor): Swatch[] {
	const values = series[color];
	if (color === 'grade')
		return values.map((grade) =>
			grade === null
				? 'ghost'
				: grade < 3
					? 'grade1'
					: grade < 6
						? 'grade2'
						: grade < 9
							? 'grade3'
							: 'grade4'
		);
	const sorted = values.filter((value) => value !== null).sort((a, b) => a - b);
	const low = sorted[Math.floor((sorted.length - 1) * TRIM)] ?? 0;
	const high = sorted[Math.ceil((sorted.length - 1) * (1 - TRIM))] ?? 0;
	return values.map((value) => {
		if (value === null) return 'ghost';
		const share = high > low ? (value - low) / (high - low) : 0.5;
		return `ramp${Math.min(4, Math.max(0, Math.floor(share * 5))) + 1}` as Swatch;
	});
}

/** The width of the route, in pixels. */
const ROUTE_WIDTH = 6;

/** Where the drawing plane lies on the screen. */
export type Placement = Readonly<{ scale: number; left: number; top: number }>;

/** Fit the route inside the padding, centred, at one scale both ways. */
export function placeRoute(plane: RoutePlane, width: number, height: number, pad: Pad): Placement {
	let [x0, x1, y0, y1] = [Infinity, -Infinity, Infinity, -Infinity];
	for (const point of plane) {
		if (!point) continue;
		x0 = Math.min(x0, point[0]);
		x1 = Math.max(x1, point[0]);
		y0 = Math.min(y0, point[1]);
		y1 = Math.max(y1, point[1]);
	}
	const roomX = Math.max(40, width - pad.l - pad.r);
	const roomY = Math.max(40, height - pad.t - pad.b);
	const scale = Math.min(roomX / Math.max(1e-6, x1 - x0), roomY / Math.max(1e-6, y1 - y0));
	return {
		scale,
		left: pad.l + (roomX - scale * (x1 - x0)) / 2 - x0 * scale,
		top: pad.t + (roomY - scale * (y1 - y0)) / 2 - y0 * scale
	};
}

/** A place: from the left and from the top. */
type Point = readonly [number, number];
/** A point of the plane in pixels. */
export const toScreen = ({ scale, left, top }: Placement, [x, y]: Point): Point => [
	left + x * scale,
	top + y * scale
];

/** Room a climb's name needs beside its dot, and above it. */
const NAME_ROOM = { x: 170, y: 28 };

/**
 * Fit the route, and lower it only when it or a climb's name (at the `named` buckets) would run
 * under the controls in the top right corner.
 */
export function placeClear(
	plane: RoutePlane,
	named: readonly number[],
	width: number,
	height: number,
	pad: Pad,
	corner: Readonly<{ width: number; height: number }>
): Placement {
	const placement = placeRoute(plane, width, height, pad);
	/** True when a label at this point would lie under the buttons in the corner. */
	const under = (point: Point | null | undefined, right: number, above: number) => {
		if (!point) return false;
		const [x, y] = toScreen(placement, point);
		return x + right > width - corner.width && y - above < corner.height;
	};
	const hidden =
		plane.some((point) => under(point, ROUTE_WIDTH, ROUTE_WIDTH)) ||
		named.some((bucket) => under(plane[bucket], NAME_ROOM.x, NAME_ROOM.y));
	const top = corner.height + NAME_ROOM.y;
	return hidden && top > pad.t ? placeRoute(plane, width, height, { ...pad, t: top }) : placement;
}

/** How close (px) the pointer must come to the route to read it. */
const NEAR = 34;

/** The bucket nearest to a place on the screen; null when the route is too far away. */
export function nearestBucket(plane: RoutePlane, placement: Placement, at: Point): number | null {
	let best: number | null = null;
	let gap = NEAR ** 2;
	plane.forEach((point, i) => {
		if (!point) return;
		const [x, y] = toScreen(placement, point);
		const distance = (x - at[0]) ** 2 + (y - at[1]) ** 2;
		if (distance < gap) [gap, best] = [distance, i];
	});
	return best;
}

/** The shapes of the land, kept so they are made only once. */
const paths = new WeakMap<Land, readonly { tint: Swatch; area: Path2D; edge: Path2D }[]>();

/** Turn the worker's shapes into paths once; moving the map only scales them. */
function landPaths(land: Land) {
	const known = paths.get(land);
	if (known) return known;
	const made = land.bands.map(({ level, areas, lines }) => {
		const area = new Path2D();
		for (let i = 0; i < areas.length;) {
			const count = areas[i++];
			for (let j = 0; j < count; j++, i += 2)
				if (j) area.lineTo(areas[i], areas[i + 1]);
				else area.moveTo(areas[i], areas[i + 1]);
			area.closePath();
		}
		const edge = new Path2D();
		for (let i = 0; i < lines.length; i += 4) {
			edge.moveTo(lines[i], lines[i + 1]);
			edge.lineTo(lines[i + 2], lines[i + 3]);
		}
		return { tint: `land${Math.min(4, Math.ceil(level / 2)) + 1}` as Swatch, area, edge };
	});
	paths.set(land, made);
	return made;
}

/** Draw the contour land; without measured altitudes the ground stays one plain tint. */
export function drawLand(
	ctx: CanvasRenderingContext2D,
	size: Readonly<{ width: number; height: number }>,
	land: Land | null,
	{ scale, left, top }: Placement,
	colors: MapColors
) {
	ctx.fillStyle = colors.land1;
	ctx.fillRect(0, 0, size.width, size.height);
	if (!land) return;
	ctx.save();
	ctx.translate(left, top);
	ctx.scale(scale, scale);
	for (const { tint, area, edge } of landPaths(land)) {
		// The outline in the same tint closes hairline seams between neighbouring cells.
		ctx.fillStyle = ctx.strokeStyle = colors[tint];
		ctx.fill(area);
		ctx.lineWidth = 1.5 / scale;
		ctx.stroke(area);
		ctx.strokeStyle = colors.contour;
		ctx.lineWidth = 0.9 / scale;
		ctx.stroke(edge);
	}
	ctx.restore();
}

/**
 * Draw loaded tiles at their rounded pixel edges, each under a translucent wash so the route
 * keeps its contrast. Neighbours share the rounded edge, so no seam shows between them.
 */
export function drawTiles(
	ctx: CanvasRenderingContext2D,
	boxes: readonly { image: CanvasImageSource; box: { left: number; top: number; size: number } }[],
	density: number,
	wash: string
) {
	for (const { image, box } of boxes) {
		const left = Math.round(box.left * density) / density;
		const top = Math.round(box.top * density) / density;
		const right = Math.round((box.left + box.size) * density) / density;
		const bottom = Math.round((box.top + box.size) * density) / density;
		ctx.drawImage(image, left, top, right - left, bottom - top);
		ctx.fillStyle = wash;
		ctx.fillRect(left, top, right - left, bottom - top);
	}
}

/** A climb's name at its top. */
export type MapName = Readonly<{ name: string; at: number }>;

/** Everything one drawing of the route needs. */
export type RouteDrawing = Readonly<{
	/** The width, in pixels. */
	width: number;
	/** The height, in pixels. */
	height: number;
	/** The measurements along the route. */
	series: SheetSeries;
	/** The route as a flat drawing. */
	plane: RoutePlane;
	/** Where the route stands on the screen. */
	placement: Placement;
	/** The color of each piece of the route. */
	swatches: readonly Swatch[];
	/** The chosen part; null when none is. */
	range: TimeSpan | null;
	/** The names of the climbs. */
	names: readonly MapName[];
	/** The colors. */
	colors: MapColors;
	/** The typeface. */
	font: string;
}>;

/** Draw the route, its start and the climb names. The moving cursor is not part of it. */
export function drawRoute(ctx: CanvasRenderingContext2D, d: RouteDrawing) {
	const { width, height, plane, placement, colors, swatches } = d;
	ctx.clearRect(0, 0, width, height);
	ctx.lineCap = ctx.lineJoin = 'round';
	const points = plane.map((point) => point && toScreen(placement, point));
	const last = points.length - 1;
	/** Stroke buckets as runs of one colour; a GPS gap breaks the line instead of crossing it. */
	const stroke = (from: number, to: number, line: number, flat?: string) => {
		ctx.lineWidth = line;
		let i = from;
		while (i < to) {
			if (!points[i] || !points[i + 1]) {
				i++;
				continue;
			}
			const swatch = swatches[i];
			ctx.beginPath();
			ctx.moveTo(...points[i]!);
			while (i < to && points[i + 1] && (flat || swatches[i] === swatch))
				ctx.lineTo(...points[++i]!);
			ctx.strokeStyle = flat ?? colors[swatch];
			ctx.stroke();
		}
	};
	if (d.range) {
		const from = bucketAt(d.series, d.range.from);
		const to = Math.min(last, Math.ceil(d.range.to / d.series.step));
		ctx.globalAlpha = 0.38;
		stroke(0, last, ROUTE_WIDTH * 0.7, colors.muted);
		ctx.globalAlpha = 1;
		stroke(from, to, ROUTE_WIDTH + 5, colors.casing);
		stroke(from, to, ROUTE_WIDTH + 0.5);
	} else {
		stroke(0, last, ROUTE_WIDTH + 3.5, colors.casing);
		stroke(0, last, ROUTE_WIDTH);
	}
	/** Draws a dot with a light edge. */
	const dot = ([x, y]: Point, radius: number) => {
		for (const [size, fill] of [
			[radius + 2.5, colors.casing],
			[radius, colors.ink]
		] as const) {
			ctx.beginPath();
			ctx.arc(x, y, size, 0, Math.PI * 2);
			ctx.fillStyle = fill;
			ctx.fill();
		}
	};
	const start = points.find((point) => point);
	if (start) dot(start, 4.5);
	ctx.font = `600 13px ${d.font}`;
	ctx.textBaseline = 'middle';
	const taken: { x: number; y: number; wide: number }[] = [];
	for (const { name, at } of d.names) {
		const point = points[bucketAt(d.series, at)];
		if (!point) continue;
		const wide = ctx.measureText(name).width + 16;
		const x = Math.max(6, Math.min(width - wide - 6, point[0] + 12));
		const y = Math.max(16, Math.min(height - 20, point[1] - 14));
		// Two names on one spot are unreadable: the later one keeps its dot and its row.
		const free = taken.every(
			(other) => Math.abs(other.y - y) >= 28 || x > other.x + other.wide || other.x > x + wide
		);
		if (free) {
			taken.push({ x, y, wide });
			ctx.fillStyle = colors.casing;
			ctx.beginPath();
			ctx.roundRect(x, y - 13, wide, 26, 13);
			ctx.fill();
			ctx.fillStyle = colors.ink;
			ctx.fillText(name, x + 8, y + 0.5);
		}
		dot(point, 3);
	}
	ctx.textBaseline = 'alphabetic';
}
