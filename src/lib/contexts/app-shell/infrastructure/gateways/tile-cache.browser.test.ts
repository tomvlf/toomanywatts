// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import { TILE_CACHE } from '../../domain/basemap';
import { browserTileCache } from './tile-cache.browser';

/** Cache Storage stand-in: a set of cache names. */
function fakeCaches(names: string[], options: { stuck?: boolean } = {}) {
	const set = new Set(names);
	return {
		set,
		delete: async (name: string) => (options.stuck ? false : set.delete(name)),
		has: async (name: string) => set.has(name)
	};
}

describe('browserTileCache', () => {
	it('deletes only the tile cache', async () => {
		const caches = fakeCaches([TILE_CACHE, 'tmw-assets-v1']);
		expect(await browserTileCache(() => caches).clear()).toEqual({ ok: true, value: undefined });
		expect([...caches.set]).toEqual(['tmw-assets-v1']);
	});

	it('succeeds when nothing was cached', async () => {
		expect((await browserTileCache(() => fakeCaches([])).clear()).ok).toBe(true);
	});

	it('reports unavailable, throwing or undeletable storage', async () => {
		expect(await browserTileCache(() => undefined).clear()).toEqual({
			ok: false,
			error: 'cache storage is unavailable'
		});
		const throwing = browserTileCache(() => {
			throw new DOMException('denied', 'SecurityError');
		});
		expect((await throwing.clear()).ok).toBe(false);
		expect(await browserTileCache(() => fakeCaches([TILE_CACHE], { stuck: true })).clear()).toEqual(
			{ ok: false, error: 'the tile cache remains' }
		);
	});
});
