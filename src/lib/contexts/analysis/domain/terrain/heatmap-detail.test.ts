// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import {
	createDetailPieces,
	PIECE_STEPS,
	pieceCorner,
	pieceKey,
	piecesIn,
	type HeatmapDetail
} from './heatmap-detail';

const SIDE = 2048;
/** A run given in piece widths, so 3.5 is the middle of column 3. */
function cut(points: [number, number][]) {
	const pieces = createDetailPieces();
	pieces.add(
		points.map(([x]) => x / SIDE),
		points.map(([, y]) => y / SIDE),
		0,
		false
	);
	return pieces.finish(1);
}
/** The runs of a piece, back in piece widths. */
const runs = ({ piece, coords, starts }: HeatmapDetail) => {
	const { x, y } = pieceCorner(piece);
	return [...starts].map((start, i) =>
		Array.from({ length: (starts[i + 1] ?? coords.length / 2) - start }, (_, p) => [
			Math.round((x * SIDE + coords[(start + p) * 2] / PIECE_STEPS) * 1000) / 1000,
			Math.round((y * SIDE + coords[(start + p) * 2 + 1] / PIECE_STEPS) * 1000) / 1000
		])
	);
};

describe('street detail', () => {
	it('keeps a run inside one piece whole', () => {
		const [piece, ...others] = cut([
			[3.2, 5.2],
			[3.4, 5.8]
		]);
		expect(others).toEqual([]);
		expect(piece.piece).toBe(pieceKey(3, 5));
		expect(runs(piece)).toEqual([
			[
				[3.2, 5.2],
				[3.4, 5.8]
			]
		]);
	});

	it('cuts a run at every border it crosses, and both sides share the point', () => {
		const pieces = cut([
			[3.5, 5.5],
			[5.5, 5.5]
		]);
		expect(pieces.map((p) => runs(p)[0])).toEqual([
			[
				[3.5, 5.5],
				[4, 5.5]
			],
			[
				[4, 5.5],
				[5, 5.5]
			],
			[
				[5, 5.5],
				[5.5, 5.5]
			]
		]);
	});

	it('crosses in every direction, over a corner and along a border', () => {
		const middle: [number, number] = [3.5, 5.5];
		for (const [dx, dy] of [
			[-1, 0],
			[0, -1],
			[0, 1],
			[-1, -1],
			[1, 1],
			[1, -1]
		]) {
			const pieces = cut([middle, [3.5 + dx, 5.5 + dy]]);
			expect(pieces.map(({ piece }) => piece).sort()).toEqual(
				[pieceKey(3, 5), pieceKey(3 + dx, 5 + dy)].sort()
			);
		}
		expect(
			cut([
				[4, 5.2],
				[4, 5.8]
			]).map(({ piece }) => piece)
		).toEqual([pieceKey(4, 5)]);
	});

	it('comes back into a piece as a second run', () => {
		const pieces = cut([
			[3.8, 5.2],
			[4.2, 5.4],
			[3.8, 5.6]
		]);
		expect(pieces.map((p) => p.starts.length)).toEqual([2, 1]);
	});

	it('counts runs per month, for months without a road here and undated ones too', () => {
		const pieces = createDetailPieces();
		const here = [3.2 / SIDE, 3.4 / SIDE];
		pieces.add(here, here, 1, true);
		pieces.add(here, here, 1, false);
		pieces.add(here, here, 3, false);
		pieces.add(here, here, 5, false);
		const [piece] = pieces.finish(5);
		expect([...piece.ends]).toEqual([0, 2, 2, 3, 3]);
		expect([...piece.fresh]).toEqual([1, 0, 0, 0]);
	});

	it('says when the exact points ran out', () => {
		const pieces = createDetailPieces(2);
		expect(pieces.isFull()).toBe(false);
		pieces.add([0.1, 0.1001], [0.1, 0.1001], 0, false);
		expect(pieces.isFull()).toBe(true);
	});

	it('lists the pieces of an area, nearest to its middle first', () => {
		const box = { west: 3.1 / SIDE, east: 5.2 / SIDE, north: 5.4 / SIDE, south: 5.6 / SIDE };
		const [first, ...rest] = piecesIn(box);
		expect(first).toBe(pieceKey(4, 5));
		expect(new Set(rest)).toEqual(new Set([pieceKey(3, 5), pieceKey(5, 5)]));
	});
});
