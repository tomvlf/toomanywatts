// SPDX-License-Identifier: Apache-2.0
import { afterEach, describe, expect, it, vi } from 'vitest';
import { planeFrame, routePlane } from '../../application/queries/route-spans';
import { placeRoute, toScreen } from '../activity/sheet-map';
import {
	browserTile,
	KEPT_TILES,
	tileBox,
	tileCover,
	tileStore,
	tileUrl,
	type LoadTile,
	type MapTile
} from './tiles';

const pad = { l: 40, r: 40, t: 40, b: 40 };
const view = { width: 600, height: 500 };

/** The OSM slippy-map formula, written out: tile coordinates at zoom z. */
const osmX = (lng: number, z: number) => ((lng + 180) / 360) * 2 ** z;
const osmY = (lat: number, z: number) => {
	const phi = (lat * Math.PI) / 180;
	return ((1 - Math.log(Math.tan(phi) + 1 / Math.cos(phi)) / Math.PI) / 2) * 2 ** z;
};

/** A north-south route of about 300 km: 2.7 degrees of latitude. */
const positions = Array.from({ length: 30 }, (_, i) => ({ lat: 50 + i * 0.09, lng: 4 }));

describe('tileBox alignment', () => {
	it('places each tile so a route point lands where toScreen puts it', () => {
		const frame = planeFrame(positions)!;
		const plane = routePlane(positions, frame)!;
		const placement = placeRoute(plane, view.width, view.height, pad);
		const cover = tileCover(frame, placement, view, 19);
		expect(cover.length).toBeGreaterThan(0);
		const z = cover[0].z;
		for (let i = 0; i < positions.length; i++) {
			const { lat, lng } = positions[i];
			const tx = Math.floor(osmX(lng, z));
			const ty = Math.floor(osmY(lat, z));
			const fx = osmX(lng, z) - tx;
			const fy = osmY(lat, z) - ty;
			const box = tileBox(frame, placement, { z, x: tx, y: ty });
			const [sx, sy] = toScreen(placement, plane[i]!);
			expect(box.left + fx * box.size).toBeCloseTo(sx, 2);
			expect(box.top + fy * box.size).toBeCloseTo(sy, 2);
		}
	});
});

describe('tileCover', () => {
	it('reaches all four edges of the view', () => {
		const frame = planeFrame(positions)!;
		const plane = routePlane(positions, frame)!;
		const placement = placeRoute(plane, view.width, view.height, pad);
		const cover = tileCover(frame, placement, view, 19);
		const z = cover[0].z;
		const world = frame.scale * placement.scale;
		const size = world / 2 ** z;
		const originX = placement.left - frame.x * world;
		const originY = placement.top - frame.y * world;
		// The leftmost tile starts at or before the view's left edge.
		const minLeft = Math.min(...cover.map((t) => originX + t.x * size));
		expect(minLeft).toBeLessThanOrEqual(0);
		// The rightmost tile ends at or after the view's right edge.
		const maxRight = Math.max(...cover.map((t) => originX + (t.x + 1) * size));
		expect(maxRight).toBeGreaterThanOrEqual(view.width);
		// Same vertically.
		const minTop = Math.min(...cover.map((t) => originY + t.y * size));
		expect(minTop).toBeLessThanOrEqual(0);
		const maxBottom = Math.max(...cover.map((t) => originY + (t.y + 1) * size));
		expect(maxBottom).toBeGreaterThanOrEqual(view.height);
	});

	it('keeps the zoom within 0..maxZoom', () => {
		const frame = planeFrame(positions)!;
		const plane = routePlane(positions, frame)!;
		const placement = placeRoute(plane, view.width, view.height, pad);
		for (const maxZoom of [0, 3, 19]) {
			const cover = tileCover(frame, placement, view, maxZoom);
			for (const tile of cover) {
				expect(tile.z).toBeGreaterThanOrEqual(0);
				expect(tile.z).toBeLessThanOrEqual(maxZoom);
			}
		}
	});

	it('wraps columns across 180 degrees in the address', () => {
		// A frame centred on the antimeridian: x near 0 or 1 in the world.
		const frame = { x: 0.001, y: 0.5, scale: 1 };
		const placement = { scale: 256 * 4, left: 300, top: 250 };
		const cover = tileCover(frame, placement, view, 19);
		const z = cover[0].z;
		const wrapped = cover.some((tile) => tile.x < 0 || tile.x >= 2 ** z);
		expect(wrapped).toBe(true);
		// The URL wraps the address back into the world.
		for (const tile of cover) {
			const url = tileUrl('https://tile.openstreetmap.org/{z}/{x}/{y}.png', tile);
			const match = url.match(/\/(\d+)\/(\d+)\/(\d+)\.png$/);
			expect(match).not.toBeNull();
			const x = Number(match![2]);
			expect(x).toBeGreaterThanOrEqual(0);
			expect(x).toBeLessThan(2 ** z);
		}
	});
});

describe('tileUrl', () => {
	it('replaces {z}, {x}, {y} and wraps a negative x', () => {
		const template = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
		expect(tileUrl(template, { z: 3, x: 4, y: 2 })).toBe(
			'https://tile.openstreetmap.org/3/4/2.png'
		);
		expect(tileUrl(template, { z: 3, x: -1, y: 2 })).toBe(
			'https://tile.openstreetmap.org/3/7/2.png'
		);
		expect(tileUrl(template, { z: 3, x: 8, y: 2 })).toBe(
			'https://tile.openstreetmap.org/3/0/2.png'
		);
	});
});

/** Flush all pending microtasks. */
const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

describe('tileStore', () => {
	/** A fake loader that resolves on the next microtask, recording every request. */
	function fakeLoad(fail = new Set<string>()) {
		const requests: string[] = [];
		const load: LoadTile = (url, signal) => {
			requests.push(url);
			return new Promise<CanvasImageSource>((resolve, reject) => {
				signal.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')));
				queueMicrotask(() => {
					if (signal.aborted) return;
					if (fail.has(url)) reject(new Error('failed'));
					else resolve({} as CanvasImageSource);
				});
			});
		};
		return { load, requests };
	}

	const tile = (x: number, y: number): MapTile => ({ z: 1, x, y });
	const urls = (tiles: readonly MapTile[]) =>
		tiles.map((t) => `https://tile.openstreetmap.org/${t.z}/${t.x}/${t.y}.png`);

	it('starts only missing tiles and is harmless when called twice', async () => {
		const { load, requests } = fakeLoad();
		let changed = 0;
		const store = tileStore(
			'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
			load,
			() => changed++
		);
		const cover = [tile(0, 0), tile(1, 0)];
		store.show(cover);
		store.show(cover);
		await flush();
		expect(requests).toEqual(urls(cover));
		expect(store.drawable).toHaveLength(2);
		expect(store.failed).toBe(false);
		expect(changed).toBeGreaterThan(0);
		store.close();
	});

	it('aborts pending tiles that leave the view', async () => {
		const { load, requests } = fakeLoad();
		const store = tileStore('https://tile.openstreetmap.org/{z}/{x}/{y}.png', load, () => {});
		store.show([tile(0, 0), tile(1, 0)]);
		// Before the microtask resolves, switch the view.
		store.show([tile(1, 1)]);
		await flush();
		expect(requests).toEqual([...urls([tile(0, 0), tile(1, 0)]), ...urls([tile(1, 1)])]);
		// The aborted tiles are gone; only the new view's tile is drawable.
		expect(store.drawable.map((d) => d.tile)).toEqual([tile(1, 1)]);
		store.close();
	});

	it("keeps the previous view's tiles until the new view settles", async () => {
		const { load } = fakeLoad();
		const store = tileStore('https://tile.openstreetmap.org/{z}/{x}/{y}.png', load, () => {});
		store.show([tile(0, 0)]);
		await flush();
		expect(store.drawable).toHaveLength(1);
		// Switch view: the old tile stays drawable while the new one loads.
		store.show([tile(1, 1)]);
		expect(store.drawable.map((d) => d.tile)).toEqual([tile(0, 0)]);
		await flush();
		expect(store.drawable.map((d) => d.tile)).toEqual([tile(1, 1)]);
		store.close();
	});

	it('reports a failure and clears it on retry', async () => {
		const fail = new Set(['https://tile.openstreetmap.org/1/0/0.png']);
		const { load } = fakeLoad(fail);
		const store = tileStore('https://tile.openstreetmap.org/{z}/{x}/{y}.png', load, () => {});
		store.show([tile(0, 0)]);
		await flush();
		expect(store.failed).toBe(true);
		expect(store.drawable).toHaveLength(0);
		// Retry with the failure cleared: show again restarts the tile.
		fail.clear();
		store.show([tile(0, 0)]);
		await flush();
		expect(store.failed).toBe(false);
		expect(store.drawable).toHaveLength(1);
		store.close();
	});

	it('keeps a limited number of tiles that left the view, the latest ones', async () => {
		const { load, requests } = fakeLoad();
		const store = tileStore('https://tile.openstreetmap.org/{z}/{x}/{y}.png', load, () => {});
		for (let x = 0; x < KEPT_TILES + 2; x++) {
			store.show([{ z: 12, x, y: 0 }]);
			await flush();
		}
		requests.length = 0;
		store.show([{ z: 12, x: KEPT_TILES, y: 0 }]);
		expect(requests).toEqual([]);
		store.show([{ z: 12, x: 0, y: 0 }]);
		expect(requests).toEqual(['https://tile.openstreetmap.org/12/0/0.png']);
		store.close();
	});

	it('is silent after close', async () => {
		const { load } = fakeLoad();
		let changed = 0;
		const store = tileStore(
			'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
			load,
			() => changed++
		);
		store.show([tile(0, 0)]);
		store.close();
		const before = changed;
		await flush();
		expect(changed).toBe(before);
	});
});

describe('browserTile', () => {
	afterEach(() => vi.unstubAllGlobals());

	it('sets CORS and referrer before src, and decodes', async () => {
		const events: string[] = [];
		class FakeImage {
			onload: (() => void) | null = null;
			onerror: (() => void) | null = null;
			set crossOrigin(value: string) {
				events.push(`crossOrigin=${value}`);
			}
			set referrerPolicy(value: string) {
				events.push(`referrerPolicy=${value}`);
			}
			set src(value: string) {
				events.push(`src=${value}`);
				queueMicrotask(() => this.onload?.());
			}
			decode() {
				events.push('decode');
				return Promise.resolve();
			}
		}
		vi.stubGlobal('Image', FakeImage);
		const layer = {
			host: 'tile.openstreetmap.org',
			url: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
			maxZoom: 19,
			attribution: '© OpenStreetMap contributors',
			attributionUrl: 'https://www.openstreetmap.org/copyright',
			referrerPolicy: 'origin' as const,
			crossOrigin: 'anonymous' as const
		};
		const load = browserTile(layer);
		const image = await load(
			'https://tile.openstreetmap.org/3/4/2.png',
			new AbortController().signal
		);
		expect(image).toBeInstanceOf(FakeImage);
		// CORS and referrer were set before src, and decode ran after src.
		expect(events).toEqual([
			'crossOrigin=anonymous',
			'referrerPolicy=origin',
			'src=https://tile.openstreetmap.org/3/4/2.png',
			'decode'
		]);
	});

	it('clears src on abort', async () => {
		const events: string[] = [];
		class FakeImage {
			onload: (() => void) | null = null;
			onerror: (() => void) | null = null;
			set crossOrigin(_value: string) {}
			set referrerPolicy(_value: string) {}
			set src(value: string) {
				events.push(`src=${value || '(cleared)'}`);
			}
			decode() {
				return Promise.resolve();
			}
		}
		vi.stubGlobal('Image', FakeImage);
		const layer = {
			host: 'tile.openstreetmap.org',
			url: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
			maxZoom: 19,
			attribution: '© OpenStreetMap contributors',
			attributionUrl: 'https://www.openstreetmap.org/copyright',
			referrerPolicy: 'origin' as const,
			crossOrigin: 'anonymous' as const
		};
		const load = browserTile(layer);
		const controller = new AbortController();
		const promise = load('https://tile.openstreetmap.org/3/4/2.png', controller.signal);
		controller.abort();
		await expect(promise).rejects.toMatchObject({ name: 'AbortError' });
		expect(events).toContain('src=(cleared)');
	});
});
