// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import { memoryBasemapStore, memoryTileCache } from '../../domain/memory';
import { ChooseBasemap } from './ChooseBasemap';

describe('ChooseBasemap', () => {
	it('saves OpenStreetMap, keeps cached tiles and returns the tile layer to draw', async () => {
		const store = memoryBasemapStore();
		const cache = memoryTileCache(['https://tile.openstreetmap.org/1/0/0.png']);
		const chosen = await ChooseBasemap(store, cache)('openstreetmap');
		expect(store.saved).toBe('openstreetmap');
		expect(cache.tiles).toHaveLength(1);
		expect(chosen).toEqual({
			ok: true,
			value: {
				choice: 'openstreetmap',
				tiles: {
					host: 'tile.openstreetmap.org',
					url: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
					maxZoom: 19,
					attribution: '© OpenStreetMap contributors',
					attributionUrl: 'https://www.openstreetmap.org/copyright',
					referrerPolicy: 'origin',
					crossOrigin: 'anonymous'
				}
			}
		});
	});

	it('switches back to the offline grid and deletes the tiles kept on the device', async () => {
		const store = memoryBasemapStore('openstreetmap');
		const cache = memoryTileCache(['https://tile.openstreetmap.org/1/0/0.png']);
		expect(await ChooseBasemap(store, cache)('none')).toEqual({
			ok: true,
			value: { choice: 'none', tiles: null }
		});
		expect(store.saved).toBe('none');
		expect(cache.tiles).toEqual([]);
	});

	it('stops tile requests even when the cached tiles cannot be deleted, and says so', async () => {
		const store = memoryBasemapStore('openstreetmap');
		const chosen = await ChooseBasemap(
			store,
			memoryTileCache([], 'cache storage is unavailable')
		)('none');
		expect(store.saved).toBe('none');
		expect(chosen).toEqual({
			ok: false,
			error:
				'Map tiles are off, but the tiles kept on this device could not be deleted: cache storage is unavailable'
		});
	});

	it('rejects unknown providers and arbitrary tile URLs without saving', async () => {
		const store = memoryBasemapStore('none');
		for (const choice of ['https://tiles.example/{z}/{x}/{y}.png', 'OpenStreetMap', '', null, 1]) {
			const chosen = await ChooseBasemap(store, memoryTileCache())(choice);
			expect(chosen.ok).toBe(false);
		}
		expect(store.saved).toBe('none');
	});

	it('reports a storage failure and leaves the cached tiles alone', async () => {
		const cache = memoryTileCache(['https://tile.openstreetmap.org/1/0/0.png']);
		const chosen = await ChooseBasemap(memoryBasemapStore(null, 'quota exceeded'), cache)('none');
		expect(chosen).toEqual({ ok: false, error: 'quota exceeded' });
		expect(cache.tiles).toHaveLength(1);
	});
});
