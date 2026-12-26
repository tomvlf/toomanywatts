// SPDX-License-Identifier: Apache-2.0
/**
 * @file Shows the map pictures from OpenStreetMap under the app's own drawing. The athlete must allow
 * this first.
 */

import type { TileLayerDto } from '$lib/contexts/app-shell/application/dto';
import { nightTiles, type NightColours } from './night';
import { browserTile, tileCover, tileStore, type MapTile } from './tiles';
import type { MapSize, MapView } from './viewport';

/** The side of a map picture, in pixels. */
const TILE = 256;

/** Whole tiles side by side: the first column and row, and how many of each. */
export type TileSheet = Readonly<{
	/** How close the map is. */
	z: number;
	/** The first column. */
	x: number;
	/** The first row. */
	y: number;
	/** How many columns. */
	columns: number;
	/** How many rows. */
	rows: number;
}>;

/** The tiles for a view, at the zoom level whose tiles are closest to their own size. */
export const tilesFor = (view: MapView, size: MapSize, maxZoom: number): MapTile[] =>
	tileCover(
		{ x: view.x, y: view.y, scale: 1 },
		{ scale: view.scale, left: size.width / 2, top: size.height / 2 },
		size,
		maxZoom
	);

/** The smallest sheet that holds these tiles, which all have one zoom level. */
export function sheetOf(tiles: readonly MapTile[]): TileSheet | null {
	if (!tiles.length) return null;
	const [xs, ys] = [tiles.map((tile) => tile.x), tiles.map((tile) => tile.y)];
	const [x, y] = [Math.min(...xs), Math.min(...ys)];
	return {
		z: tiles[0].z,
		x,
		y,
		columns: Math.max(...xs) - x + 1,
		rows: Math.max(...ys) - y + 1
	};
}

/** Where the sheet belongs for this view: a CSS translate and scale from 0 0. */
export function sheetPlace({ z, x, y }: TileSheet, view: MapView, size: MapSize) {
	const across = 2 ** z;
	return {
		x: (x / across - view.x) * view.scale + size.width / 2,
		y: (y / across - view.y) * view.scale + size.height / 2,
		scale: view.scale / across / TILE
	};
}

/**
 * OpenStreetMap under the roads, on one canvas of whole tiles at their own size: a tile that
 * arrives is copied in without scaling, and moving or zooming the map only moves the canvas
 * by CSS. Where a tile is missing the canvas stays clear, so the drawn land shows.
 */
export function tileGround(
	canvas: HTMLCanvasElement,
	layer: TileLayerDto,
	/** Night colours, or null for the tiles as they are. */
	colours: NightColours | null,
	/** The canvas changed; `failed` when a tile of the view could not be loaded. */
	changed: (state: Readonly<{ drawn: number; failed: boolean }>) => void
) {
	/** What is asked for, and what the canvas holds until the next paint. */
	let sheet: TileSheet | null = null;
	let painted: TileSheet | null = null;
	let queued = 0;
	const load = browserTile(layer);
	const store = tileStore(layer.url, colours ? nightTiles(load, colours) : load, () => {
		// Many tiles can arrive together: copy them in once per screen frame.
		queued ||= requestAnimationFrame(paint);
	});

	/** Draws the loaded map pictures. */
	function paint() {
		queued = 0;
		if (!sheet) return;
		// Setting the size also clears what was there.
		canvas.width = sheet.columns * TILE;
		canvas.height = sheet.rows * TILE;
		painted = sheet;
		const pen = canvas.getContext('2d');
		const tiles = store.drawable;
		for (const { tile, image } of tiles) {
			// Tiles of the view before this one may be of another zoom level.
			const side = TILE * 2 ** (sheet.z - tile.z);
			pen?.drawImage(
				image,
				tile.x * side - sheet.x * TILE,
				tile.y * side - sheet.y * TILE,
				side,
				side
			);
		}
		changed({ drawn: tiles.length, failed: store.failed });
	}

	return {
		/** Ask for the tiles of a view at rest; the ones already here are not asked for again. */
		show(view: MapView, size: MapSize) {
			const tiles = tilesFor(view, size, layer.maxZoom);
			store.show(tiles);
			sheet = sheetOf(tiles);
			queued ||= requestAnimationFrame(paint);
		},
		/** Where the canvas belongs for this view, or null before the first tiles. */
		place: (view: MapView, size: MapSize) => painted && sheetPlace(painted, view, size),
		/** Stops loading, because the map closed. */
		close() {
			cancelAnimationFrame(queued);
			store.close();
		}
	};
}
