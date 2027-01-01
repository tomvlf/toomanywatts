// SPDX-License-Identifier: Apache-2.0
/**
 * @file Reads the finer lines of the roads when the map comes close.
 */

import { settled, type Result } from '$lib/shared-kernel/types';
import { DETAIL_SCALE, piecesIn, type StoredHeatmapDetail } from '../../application/dto';
import type { MapSize, MapView } from '../map/viewport';

/** Pieces this share of the map beyond its edges are read too, so a drag finds them ready. */
const AROUND = 0.4;

/**
 * Fetches street detail for what the map shows: one piece at a time, those nearest the middle
 * first, each once. Pieces the map moved away from before their turn are not read.
 */
export function streetDetail(deps: {
	/** The pieces that exist; anywhere else there is no road. */
	pieces: Iterable<number>;
	/** Null when a newer overview replaced this one; its own detail follows with it. */
	read: (piece: number) => Promise<Result<StoredHeatmapDetail | null>>;
	/** Hands a piece that was read to the map. */
	give: (detail: StoredHeatmapDetail) => void;
	/** Called when a piece cannot be read. */
	fail: (reason: string) => void;
}) {
	const left = new Set(deps.pieces);
	let wanted: number[] = [];
	let busy = false;
	let closed = false;

	/** Loads the next wanted piece; one at a time. */
	async function next() {
		if (busy || closed) return;
		const piece = wanted.shift();
		if (piece === undefined) return;
		busy = true;
		left.delete(piece);
		const found = await settled(() => deps.read(piece));
		busy = false;
		if (closed) return;
		if (!found.ok) {
			// Coarse lines stay; asking again for every piece would only repeat the reason.
			closed = true;
			return deps.fail(found.error);
		}
		if (found.value) deps.give(found.value);
		void next();
	}

	return {
		/** Fetch what this view still misses; nothing when it is zoomed out. */
		want(view: MapView, size: MapSize): void {
			const [reachX, reachY] = [size.width, size.height].map(
				(side) => ((0.5 + AROUND) * side) / view.scale
			);
			wanted =
				view.scale < DETAIL_SCALE
					? []
					: piecesIn({
							west: view.x - reachX,
							east: view.x + reachX,
							north: view.y - reachY,
							south: view.y + reachY
						}).filter((piece) => left.has(piece));
			void next();
		},
		/** Stops loading, because the page closed. */
		close(): void {
			closed = true;
		}
	};
}
