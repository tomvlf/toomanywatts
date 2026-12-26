// SPDX-License-Identifier: Apache-2.0
/**
 * @file Draws hills around a route, made from the heights the athlete rode over.
 */

/** One point of the route on the drawing plane, with its measured altitude in metres. */
export type LandPoint = Readonly<{ x: number; y: number; alt: number }>;

/**
 * Height bands around a route, drawn as a contour map. The shapes are on the drawing plane, so
 * the page only scales them; nothing here comes from map tiles or the network. The land is a
 * picture of the ride's own altitudes spread to the sides, not a survey of the terrain.
 */
export type Land = Readonly<{
	/** From the lowest band's upper edge up; the ground below the first edge is the backdrop. */
	bands: readonly LandBand[];
}>;

/** Everything at or above one height: polygons to fill and the contour line at its edge. */
export type LandBand = Readonly<{
	/** 1 is just above the lowest ground, `LAND_LEVELS - 1` the highest. */
	level: number;
	/** Polygons as runs of `count, x, y, x, y, ...`. */
	areas: Float32Array;
	/** Line pieces as `x1, y1, x2, y2`. */
	lines: Float32Array;
}>;

/** Half the drawn land's width and height, in units where the route's longer side is 1.06. */
const HALF_WIDTH = 2.35;
/** Half the height. */
const HALF_HEIGHT = 1.775;
/** The longer side of a route on the drawing plane. */
export const LAND_SPAN = 1.06;
/** How many columns the grid has. */
const COLUMNS = 104;
/** How many rows the grid has. */
const ROWS = 80;
/** The outermost cells reach this far, so a small route on a wide screen never shows an edge. */
const FAR = 14;
/** Height bands between the lowest and the highest ground. */
export const LAND_LEVELS = 9;
/** Route points that shape the land; more only cost time. */
export const LAND_POINTS = 171;
/** How far an altitude reaches sideways, and how fast it fades. */
const REACH = 0.0035;
/** How fast it fades: higher is faster. */
const FADE = 1.7;

/** Where a grid line lies on the plane, also between two lines; the outermost ones lie `FAR`. */
function lineAt(index: number, count: number, half: number): number {
	/** Where a grid line lies when all lines are evenly spread. */
	const place = (i: number) => (2 * half * i) / (count - 1) - half;
	if (index < 1) return -FAR + (place(1) + FAR) * index;
	if (index > count - 2) return FAR - (FAR - place(count - 2)) * (count - 1 - index);
	return place(index);
}

/**
 * Altitude at every grid corner: the route's altitudes weighted by nearness. The outermost
 * corners repeat their neighbours, so contours run straight out from there.
 */
function heights(points: readonly LandPoint[]) {
	/** Keeps a line number away from the outer edge. */
	const inner = (index: number, count: number) => Math.min(count - 2, Math.max(1, index));
	const grid = new Float64Array(COLUMNS * ROWS);
	for (let row = 0; row < ROWS; row++)
		for (let column = 0; column < COLUMNS; column++) {
			const x = lineAt(inner(column, COLUMNS), COLUMNS, HALF_WIDTH);
			const y = lineAt(inner(row, ROWS), ROWS, HALF_HEIGHT);
			let sum = 0;
			let total = 0;
			for (const point of points) {
				const near = 1 / ((x - point.x) ** 2 + (y - point.y) ** 2 + REACH) ** FADE;
				sum += near * point.alt;
				total += near;
			}
			grid[row * COLUMNS + column] = sum / total;
		}
	return grid;
}

/**
 * Build the land around a route centred on 0,0 whose longer side is `LAND_SPAN`. Null when
 * fewer than two altitudes were measured: land is never invented for a route without them.
 */
export function land(points: readonly LandPoint[]): Land | null {
	const usable = points.filter((p) => [p.x, p.y, p.alt].every(Number.isFinite));
	if (usable.length < 2) return null;
	const grid = heights(usable);
	let low = Infinity;
	let high = -Infinity;
	for (const value of grid) {
		if (value < low) low = value;
		if (value > high) high = value;
	}
	// Level ground has no bands to tell apart.
	if (high - low < 1) return { bands: [] };
	/** The spot on the ground where a column and a row cross. */
	const at = (column: number, row: number): [number, number] => [
		lineAt(column, COLUMNS, HALF_WIDTH),
		lineAt(row, ROWS, HALF_HEIGHT)
	];
	const bands: LandBand[] = [];
	for (let level = 1; level < LAND_LEVELS; level++) {
		const edge = low + ((high - low) * level) / LAND_LEVELS;
		const areas: number[] = [];
		const lines: number[] = [];
		/** Adds one flat shape to the list: first its number of corners, then the corners. */
		const polygon = (corners: readonly (readonly [number, number])[]) => {
			areas.push(corners.length);
			for (const [x, y] of corners) areas.push(x, y);
		};
		for (let row = 0; row < ROWS - 1; row++) {
			// Cells wholly above the edge merge into one strip per row.
			let open = -1;
			/** Ends the row of joined squares and adds it as one shape. */
			const close = (until: number) => {
				if (open >= 0)
					polygon([at(open, row), at(until, row), at(until, row + 1), at(open, row + 1)]);
				open = -1;
			};
			for (let column = 0; column < COLUMNS - 1; column++) {
				const corners: [number, number][] = [
					[column, row],
					[column + 1, row],
					[column + 1, row + 1],
					[column, row + 1]
				];
				const above = corners.map(([c, r]) => grid[r * COLUMNS + c] - edge);
				const inside = above.filter((value) => value >= 0).length;
				if (inside === 4) {
					if (open < 0) open = column;
					continue;
				}
				close(column);
				if (!inside) continue;
				const shape: [number, number][] = [];
				const cuts: [number, number][] = [];
				for (let i = 0; i < 4; i++) {
					const next = (i + 1) % 4;
					if (above[i] >= 0) shape.push(at(...corners[i]));
					if (above[i] >= 0 === above[next] >= 0) continue;
					const share = above[i] / (above[i] - above[next]);
					const cut = at(
						corners[i][0] + (corners[next][0] - corners[i][0]) * share,
						corners[i][1] + (corners[next][1] - corners[i][1]) * share
					);
					shape.push(cut);
					cuts.push(cut);
				}
				polygon(shape);
				for (let i = 0; i + 1 < cuts.length; i += 2) lines.push(...cuts[i], ...cuts[i + 1]);
			}
			close(COLUMNS - 1);
		}
		bands.push({ level, areas: Float32Array.from(areas), lines: Float32Array.from(lines) });
	}
	return { bands };
}
