// SPDX-License-Identifier: Apache-2.0
/**
 * Street detail for the heatmap page: the same runs as the overview, exact enough to zoom in
 * on a street, cut into pieces of the world so the page reads only what is in view. Pure.
 */

/** Lines are exact to one pixel at this zoom, about 1.5 m at 51 degrees north: less than GPS drift. */
export const DETAIL_ZOOM = 16;
/** A piece is one map tile of this zoom, about 12 km wide at 51 degrees north. */
export const PIECE_ZOOM = 11;
/** How many pieces fit beside each other around the world. */
const PIECES = 2 ** PIECE_ZOOM;
/** Steps along the side of a piece, so a coordinate fits 16 bits: about 20 cm. */
export const PIECE_STEPS = 65_535;
/** From this zoom on the overview would look coarse. */
const DETAIL_FROM_ZOOM = 12.5;
/** CSS pixels the whole world is wide from which the pieces are drawn. */
export const DETAIL_SCALE = 256 * 2 ** DETAIL_FROM_ZOOM;
/** Exact points one sport may hold, 16 MB; nine years of rides use a fifth of it. */
export const MAX_DETAIL_POINTS = 4_000_000;

/** One piece of one sport's roads. Runs are in month order, undated ones last. */
export type HeatmapDetail = Readonly<{
	/** See `pieceKey`. */
	piece: number;
	/** x,y pairs of every run, 0 to `PIECE_STEPS` from the piece's top left corner. */
	coords: Uint16Array<ArrayBuffer>;
	/** First point of each run. */
	starts: Uint32Array<ArrayBuffer>;
	/** 1 where the run was new road when it was ridden. */
	fresh: Uint8Array<ArrayBuffer>;
	/** Per month of the overview, the number of runs up to and including it. */
	ends: Uint32Array<ArrayBuffer>;
}>;

/** The number of a piece, from its column and row. */
export const pieceKey = (column: number, row: number): number => column * PIECES + row;
/** The top left corner of a piece on the world square, and its width there. */
export const pieceCorner = (piece: number) => ({
	x: Math.floor(piece / PIECES) / PIECES,
	y: (piece % PIECES) / PIECES
});
/** The width of a piece, as a part of the world. */
export const PIECE_WIDTH = 1 / PIECES;

/** The pieces a part of the world square touches, those nearest its middle first. */
export function piecesIn(
	/** The part of the world, with its four edges. */
	box: Readonly<{ west: number; north: number; east: number; south: number }>
): number[] {
	/** The column or row of the piece in which a place lies. */
	const cell = (v: number) => Math.min(PIECES - 1, Math.max(0, Math.floor(v * PIECES)));
	const found: { piece: number; away: number }[] = [];
	const [midX, midY] = [
		((box.west + box.east) / 2) * PIECES,
		((box.north + box.south) / 2) * PIECES
	];
	for (let column = cell(box.west); column <= cell(box.east); column++)
		for (let row = cell(box.north); row <= cell(box.south); row++)
			found.push({
				piece: pieceKey(column, row),
				away: (column + 0.5 - midX) ** 2 + (row + 0.5 - midY) ** 2
			});
	return found.sort((a, b) => a.away - b.away).map(({ piece }) => piece);
}

/** One piece while it is being filled. */
type Piece = { coords: number[]; starts: number[]; fresh: number[]; ends: number[] };

/** Cuts runs into pieces; runs go in month by month, undated ones last. */
export function createDetailPieces(maxPoints = MAX_DETAIL_POINTS) {
	const pieces = new Map<number, Piece>();
	let points = 0;

	/** Store one part of a run that lies in one piece; coordinates count in pieces. */
	const store = (column: number, row: number, part: number[], month: number, fresh: boolean) => {
		const steps: number[] = [];
		for (let i = 0; i < part.length; i += 2) {
			const x = Math.round((part[i] - column) * PIECE_STEPS);
			const y = Math.round((part[i + 1] - row) * PIECE_STEPS);
			steps.push(Math.min(PIECE_STEPS, Math.max(0, x)), Math.min(PIECE_STEPS, Math.max(0, y)));
		}
		// A run that only touches the border leaves nothing here.
		if (steps.every((step, i) => step === steps[i % 2])) return;
		const key = pieceKey(column, row);
		let piece = pieces.get(key);
		if (!piece) pieces.set(key, (piece = { coords: [], starts: [], fresh: [], ends: [] }));
		// Months this piece skipped end where the last one did.
		while (piece.ends.length < month) piece.ends.push(piece.starts.length);
		piece.starts.push(piece.coords.length / 2);
		piece.fresh.push(fresh ? 1 : 0);
		for (const step of steps) piece.coords.push(step);
		points += steps.length / 2;
	};

	return {
		/** True once the exact points ran out: later runs may come in coarser, but still come. */
		isFull: () => points >= maxPoints,
		/** One connected run on the world square; `month` counts from the overview's first. */
		add(xs: ArrayLike<number>, ys: ArrayLike<number>, month: number, fresh: boolean): void {
			/** The column or row, kept within the map. */
			const cell = (v: number) => Math.min(PIECES - 1, Math.max(0, Math.floor(v)));
			let [ax, ay] = [xs[0] * PIECES, ys[0] * PIECES];
			let [column, row] = [cell(ax), cell(ay)];
			let part = [ax, ay];
			for (let i = 1; i < xs.length; i++) {
				const [bx, by] = [xs[i] * PIECES, ys[i] * PIECES];
				const [dx, dy] = [bx - ax, by - ay];
				// Walk the leg from border to border until its end lies in the piece.
				while (column !== cell(bx) || row !== cell(by)) {
					const toX = column === cell(bx) ? Infinity : (column + (dx > 0 ? 1 : 0) - ax) / dx;
					const toY = row === cell(by) ? Infinity : (row + (dy > 0 ? 1 : 0) - ay) / dy;
					const t = Math.min(1, Math.max(0, Math.min(toX, toY)));
					const [x, y] = [ax + dx * t, ay + dy * t];
					part.push(x, y);
					store(column, row, part, month, fresh);
					if (toX <= toY) column += dx > 0 ? 1 : -1;
					if (toY <= toX) row += dy > 0 ? 1 : -1;
					part = [x, y];
				}
				part.push(bx, by);
				[ax, ay] = [bx, by];
			}
			store(column, row, part, month, fresh);
		},
		/** Every piece with a road in it; `months` as in the overview. */
		finish(months: number): HeatmapDetail[] {
			return [...pieces]
				.sort(([a], [b]) => a - b)
				.map(([piece, { coords, starts, fresh, ends }]) => ({
					piece,
					coords: Uint16Array.from(coords),
					starts: Uint32Array.from(starts),
					fresh: Uint8Array.from(fresh),
					ends: Uint32Array.from({ length: months }, (_, m) => ends[m] ?? starts.length)
				}));
		}
	};
}
