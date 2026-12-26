// SPDX-License-Identifier: Apache-2.0
/**
 * @file Decides which map pictures are needed, loads them and keeps a few.
 */

import type { TileLayerDto } from '$lib/contexts/app-shell/application/dto';
import type { PlaneFrame } from '../../application/queries/route-spans';

/** Where the plane's origin lands on the screen, and its scale. */
type Placement = Readonly<{ scale: number; left: number; top: number }>;

/** One tile; x may lie outside the world, and its address wraps around. */
export type MapTile = Readonly<{ z: number; x: number; y: number }>;

/** The pixels one tile of the view occupies, given the frame and the placement. */
export function tileBox(
	frame: PlaneFrame,
	{ scale, left, top }: Placement,
	{ z, x, y }: MapTile
): { left: number; top: number; size: number } {
	const world = frame.scale * scale; // the whole world in pixels
	const size = world / 2 ** z;
	return {
		left: left - frame.x * world + x * size,
		top: top - frame.y * world + y * size,
		size
	};
}

/**
 * The tiles that cover the view, at the zoom whose tiles are drawn closest to their own size
 * (256 px). Rows stay within the world; columns wrap across 180 degrees.
 */
export function tileCover(
	frame: PlaneFrame,
	placement: Placement,
	view: Readonly<{ width: number; height: number }>,
	maxZoom: number
): MapTile[] {
	const world = frame.scale * placement.scale;
	const z = Math.max(0, Math.min(maxZoom, Math.round(Math.log2(world / 256))));
	const size = world / 2 ** z;
	const originX = placement.left - frame.x * world;
	const originY = placement.top - frame.y * world;
	const firstX = Math.floor(-originX / size);
	const lastX = Math.floor((view.width - originX) / size);
	const firstY = Math.max(0, Math.floor(-originY / size));
	const lastY = Math.min(2 ** z - 1, Math.floor((view.height - originY) / size));
	const tiles: MapTile[] = [];
	for (let x = firstX; x <= lastX; x++)
		for (let y = firstY; y <= lastY; y++) tiles.push({ z, x, y });
	return tiles;
}

/** The tile's address in the template; x wraps around the world. */
export function tileUrl(template: string, tile: MapTile): string {
	const wrap = 2 ** tile.z;
	const x = ((tile.x % wrap) + wrap) % wrap;
	return template
		.replace('{z}', String(tile.z))
		.replace('{x}', String(x))
		.replace('{y}', String(tile.y));
}

/** Loaded tiles kept in memory after they left the view; the oldest go first. */
export const KEPT_TILES = 64;

/** Loads one picture; it can be stopped halfway. */
export type LoadTile = (url: string, signal: AbortSignal) => Promise<CanvasImageSource>;

/** One picture and how far its loading is. */
type Entry = {
	/** Its place on the map. */
	tile: MapTile;
	/** Its address. */
	url: string;
	/** Stops the loading. */
	controller: AbortController;
	/** The loading itself. */
	promise: Promise<CanvasImageSource>;
	/** How far it is: loading, ready or failed. */
	state: 'loading' | 'ready' | 'failed';
	/** The picture; null until it is loaded. */
	image: CanvasImageSource | null;
};

/**
 * The tiles of the current view. `show` starts only missing tiles, aborts pending ones that
 * left the view, retries failed ones, and is harmless when called twice with the same view.
 * The previous view's tiles stay drawable until every tile of the new view has loaded or
 * failed, so a sheet height change never blanks the map. An aborted load is not a failure.
 * After `close`, nothing calls `changed`.
 */
export function tileStore(
	template: string,
	load: LoadTile,
	changed: () => void
): {
	/** Shows these pictures. */
	show(cover: readonly MapTile[]): void;
	/** Loaded tiles, those of the previous view first. */
	readonly drawable: readonly { tile: MapTile; image: CanvasImageSource }[];
	/** A tile of the current view could not be loaded. */
	readonly failed: boolean;
	/** Stops everything. */
	close(): void;
} {
	let current: MapTile[] = [];
	const entries = new Map<string, Entry>();
	/** The previous view's loaded tiles, kept until the new view settles. */
	let previous: { tile: MapTile; image: CanvasImageSource }[] = [];
	let closed = false;
	let failed = false;

	/** The name of one square map picture: how far zoomed in, column and row. */
	const key = (tile: MapTile) => `${tile.z}/${tile.x}/${tile.y}`;
	/** True when this picture is in the current view. */
	const inView = (tile: MapTile) => current.some((t) => key(t) === key(tile));

	/** Drops the previous view once the current one has loaded, and notes failures. */
	function settle() {
		if (closed) return;
		// Every tile of the current view has loaded or failed: drop the previous view.
		const pending = [...entries.values()].some((e) => e.state === 'loading' && inView(e.tile));
		if (!pending && previous.length) previous = [];
		failed = [...entries.values()].some((e) => e.state === 'failed' && inView(e.tile));
		changed();
	}

	/** Starts loading one picture. */
	function start(tile: MapTile) {
		const url = tileUrl(template, tile);
		const controller = new AbortController();
		const entry: Entry = {
			tile,
			url,
			controller,
			promise: load(url, controller.signal),
			state: 'loading',
			image: null
		};
		entries.set(key(tile), entry);
		entry.promise.then(
			(image) => {
				if (closed || entries.get(key(tile)) !== entry) return;
				entry.state = 'ready';
				entry.image = image;
				settle();
			},
			() => {
				if (closed || entries.get(key(tile)) !== entry) return;
				if (controller.signal.aborted) {
					entries.delete(key(tile));
				} else {
					entry.state = 'failed';
				}
				settle();
			}
		);
	}

	return {
		/** Shows another part of the map; the old pictures stay until the new ones are there. */
		show(cover) {
			if (closed) return;
			const wanted = new Set(cover.map(key));
			// The tiles of the old view that are loaded stay drawable during the transition.
			const oldView = current.filter((t) => !wanted.has(key(t)));
			const kept = oldView
				.map((t) => entries.get(key(t)))
				.filter((e): e is Entry => !!e && e.state === 'ready')
				.map((e) => ({ tile: e.tile, image: e.image! }));
			if (kept.length) previous = kept;
			// Abort pending tiles that left the view.
			for (const [k, entry] of entries) {
				if (entry.state === 'loading' && !wanted.has(k)) {
					entry.controller.abort();
					entries.delete(k);
				}
			}
			current = [...cover];
			// Start only missing tiles; retry failed ones.
			for (const tile of cover) {
				const k = key(tile);
				const entry = entries.get(k);
				if (!entry || entry.state === 'failed') {
					entries.delete(k);
					start(tile);
				}
			}
			// What is in view counts as used last; of the rest only the latest stay.
			for (const k of wanted) {
				const entry = entries.get(k)!;
				entries.delete(k);
				entries.set(k, entry);
			}
			const spare = [...entries.keys()].filter((k) => !wanted.has(k));
			for (const k of spare.slice(0, Math.max(0, spare.length - KEPT_TILES))) entries.delete(k);
			failed = [...entries.values()].some((e) => e.state === 'failed' && inView(e.tile));
		},
		get drawable() {
			const ready = new Map(
				[...entries.values()]
					.filter((e) => e.state === 'ready' && inView(e.tile))
					.map((e) => [key(e.tile), { tile: e.tile, image: e.image! }])
			);
			const seen = new Set<string>();
			const out: { tile: MapTile; image: CanvasImageSource }[] = [];
			for (const item of [...previous, ...ready.values()]) {
				const k = key(item.tile);
				if (!seen.has(k)) {
					seen.add(k);
					out.push(item);
				}
			}
			return out;
		},
		get failed() {
			return failed;
		},
		/** Stops all loading. */
		close() {
			closed = true;
			for (const entry of entries.values()) entry.controller.abort();
			entries.clear();
			previous = [];
		}
	};
}

/**
 * Load one tile in the browser: CORS and referrer are set before `src`, and decoding stays
 * off the main thread. On abort the `src` is cleared so the request is dropped.
 */
export const browserTile = (layer: TileLayerDto): LoadTile => {
	return (url, signal) => {
		const controller = new AbortController();
		/** Called when the picture is no longer wanted. */
		const onAbort = () => controller.abort();
		if (signal.aborted) controller.abort();
		else signal.addEventListener('abort', onAbort, { once: true });
		return new Promise<CanvasImageSource>((resolve, reject) => {
			const image = new Image();
			image.crossOrigin = layer.crossOrigin;
			image.referrerPolicy = layer.referrerPolicy;
			controller.signal.addEventListener('abort', () => {
				image.src = '';
				reject(new DOMException('Aborted', 'AbortError'));
			});
			image.onload = () => {
				image.decode().then(
					() => resolve(image),
					() => reject(new Error('decode failed'))
				);
			};
			image.onerror = () => reject(new Error('tile failed to load'));
			image.src = url;
		});
	};
};
