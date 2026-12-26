// SPDX-License-Identifier: Apache-2.0
/**
 * Which stretches of a ride were never ridden before. The world is a grid of zoom-20 cells
 * (38 m at the equator, 24 m at 51 degrees north); a stretch is known when an earlier
 * activity came within one cell of it. GPS drift and the other side of the street
 * therefore count as the same road, and so do two roads that close together. Pure.
 */

/** Cells along one edge of the world. */
const CELLS = 2 ** 20;
/** Cells are kept as bitmaps, one per zoom-14 tile of 64 by 64 cells. */
const TILE_BITS = 6;
/** How many cells there are along one side of a tile. */
const TILE_CELLS = 2 ** TILE_BITS;
/** How many tiles there are along one edge of the world. */
const TILES = CELLS / TILE_CELLS;
/** Metres round the parallel at the equator, on the mean earth radius. */
const EQUATOR_M = 40_030_229;
/** A shorter new or known stretch is drift or a crossing, and takes its neighbour's label. */
export const MIN_STRETCH_M = 60;
/** Two fixes further apart than this say nothing about the road between them. */
export const MAX_LEG_M = 1_000;
/** Own cells count as passed only this many cells back, so a rider never meets their own tail. */
const TAIL_CELLS = 4;

/** `Math.hypot` guards against overflow and is several times slower; this runs per fix. */
const distance = (dx: number, dy: number) => Math.sqrt(dx * dx + dy * dy);

/** Metres per world width at a Web Mercator y: the world shrinks towards the poles. */
const metresPerWorld = (y: number) => EQUATOR_M / Math.cosh(Math.PI * (1 - 2 * y));

/** One connected line on the world square, entirely new road or entirely known. */
export type RoadStretch = Readonly<{
	/** The points from left to right. */
	xs: readonly number[];
	/** The points from top to bottom. */
	ys: readonly number[];
	/** Whether it is new road. */
	fresh: boolean;
}>;

/** What one activity added: its lines cut where new road starts and ends, and the new length. */
export type RoadStretches = Readonly<{ stretches: readonly RoadStretch[]; newKm: number }>;

/** Remembers every road ridden so far; activities go in oldest first. */
export type RoadGrid = Readonly<{
	/** Compare one activity's lines (world x and y) with everything before, then remember it. */
	ride(lines: readonly Readonly<{ xs: readonly number[]; ys: readonly number[] }>[]): RoadStretches;
}>;

/**
 * Split legs so no piece is longer than a cell, and break the line where a leg is too long
 * to be a road. Without the pieces, a device that writes a fix every 100 m would leave gaps
 * in the grid, and the next ride on the same road would look new.
 */
function pieces(xs: readonly number[], ys: readonly number[]) {
	const lines: { xs: number[]; ys: number[] }[] = [];
	let line = { xs: [xs[0]], ys: [ys[0]] };
	for (let i = 1; i < xs.length; i++) {
		const dx = xs[i] - xs[i - 1];
		const dy = ys[i] - ys[i - 1];
		if (distance(dx, dy) * metresPerWorld(ys[i]) > MAX_LEG_M) {
			lines.push(line);
			line = { xs: [xs[i]], ys: [ys[i]] };
			continue;
		}
		const parts = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dy)) * CELLS));
		for (let p = 1; p <= parts; p++) {
			line.xs.push(p === parts ? xs[i] : xs[i - 1] + (dx * p) / parts);
			line.ys.push(p === parts ? ys[i] : ys[i - 1] + (dy * p) / parts);
		}
	}
	lines.push(line);
	return lines.filter((l) => l.xs.length > 1);
}

/**
 * Give every stretch under `MIN_STRETCH_M` the label of the one before it; a short first
 * stretch takes the label of the next. A line that is short as a whole keeps its own.
 */
function smooth(fresh: Uint8Array, metres: Float64Array) {
	const n = fresh.length;
	/** Where a run of all new or all known points ends. */
	const end = (from: number) => {
		let to = from;
		while (to < n && fresh[to] === fresh[from]) to++;
		return to;
	};
	/** The length in metres of a run of points. */
	const length = (from: number, to: number) => {
		let sum = 0;
		for (let i = from; i < to; i++) sum += metres[i];
		return sum;
	};
	const first = end(1);
	if (first < n && length(1, first) < MIN_STRETCH_M) fresh.fill(fresh[first], 1, first);
	let from = end(1);
	while (from < n) {
		const to = end(from);
		if (length(from, to) < MIN_STRETCH_M) fresh.fill(fresh[from - 1], from, to);
		from = to;
	}
}

/** An empty grid: the first activity is all new road. */
export function createRoadGrid(): RoadGrid {
	const tiles = new Map<number, Uint8Array>();
	/** The place of a square within its block. */
	const slot = (cx: number, cy: number) =>
		(cy % TILE_CELLS) * (TILE_CELLS / 8) + ((cx % TILE_CELLS) >> 3);
	/** The number of the block that holds a square. */
	const tileKey = (cx: number, cy: number) => (cx >> TILE_BITS) * TILES + (cy >> TILE_BITS);
	/** 1 when the athlete has been in this square before, else 0. */
	const known = (cx: number, cy: number) =>
		((tiles.get(tileKey(cx, cy))?.[slot(cx, cy)] ?? 0) >> (cx & 7)) & 1;
	/** The cell and the eight around it, kept within the world. */
	const around = (cx: number, cy: number, visit: (x: number, y: number) => void) => {
		for (let x = Math.max(0, cx - 1); x <= Math.min(CELLS - 1, cx + 1); x++)
			for (let y = Math.max(0, cy - 1); y <= Math.min(CELLS - 1, cy + 1); y++) visit(x, y);
	};
	/** Notes that the athlete has been in this square. */
	const mark = (x: number, y: number) => {
		const key = tileKey(x, y);
		let tile = tiles.get(key);
		if (!tile) tiles.set(key, (tile = new Uint8Array((TILE_CELLS * TILE_CELLS) / 8)));
		tile[slot(x, y)] |= 1 << (x & 7);
	};
	/** The column or row of the square in which a place lies. */
	const cell = (v: number) => Math.min(CELLS - 1, Math.max(0, Math.floor(v * CELLS)));

	return {
		/** Takes one activity, and says which roads were new and how many kilometres. */
		ride(input) {
			const stretches: RoadStretch[] = [];
			let newKm = 0;
			/** Cells this activity passed, so the way back over a new road adds no length. */
			const own = new Set<number>();
			const lines = input.flatMap(({ xs, ys }) => (xs.length > 1 ? pieces(xs, ys) : []));
			for (const { xs, ys } of lines) {
				const n = xs.length;
				// Index i describes the leg that ends at point i; index 0 is unused.
				const fresh = new Uint8Array(n);
				const metres = new Float64Array(n);
				for (let i = 1; i < n; i++) {
					fresh[i] = known(cell(xs[i]), cell(ys[i])) ? 0 : 1;
					metres[i] = distance(xs[i] - xs[i - 1], ys[i] - ys[i - 1]) * metresPerWorld(ys[i]);
				}
				smooth(fresh, metres);
				let tail = 0;
				let last = -1;
				/** Handles one point; the same square twice in a row counts once. */
				const pass = (i: number) => {
					const cx = cell(xs[i]);
					const cy = cell(ys[i]);
					if (cx * CELLS + cy === last) return;
					last = cx * CELLS + cy;
					around(cx, cy, (x, y) => own.add(x * CELLS + y));
				};
				for (let i = 1; i < n; i++) {
					if (fresh[i] && !own.has(cell(xs[i]) * CELLS + cell(ys[i]))) newKm += metres[i] / 1000;
					while (distance(xs[i] - xs[tail], ys[i] - ys[tail]) * CELLS > TAIL_CELLS) pass(tail++);
				}
				while (tail < n) pass(tail++);
				let from = 1;
				for (let i = 2; i <= n; i++) {
					if (i < n && fresh[i] === fresh[from]) continue;
					stretches.push({
						xs: xs.slice(from - 1, i),
						ys: ys.slice(from - 1, i),
						fresh: fresh[from] === 1
					});
					from = i;
				}
			}
			let last = -1;
			for (const { xs, ys } of lines)
				for (let i = 0; i < xs.length; i++) {
					const [cx, cy] = [cell(xs[i]), cell(ys[i])];
					if (cx * CELLS + cy === last) continue;
					last = cx * CELLS + cy;
					around(cx, cy, mark);
				}
			return { stretches, newKm };
		}
	};
}
