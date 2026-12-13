// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import { memoryBasemapStore } from '../../domain/memory';
import { ChooseBasemap } from './ChooseBasemap';

describe('ChooseBasemap', () => {
	it('saves OpenStreetMap and returns the tile layer to draw', () => {
		const store = memoryBasemapStore();
		const chosen = ChooseBasemap(store)('openstreetmap');
		expect(store.saved).toBe('openstreetmap');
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
					referrerPolicy: 'origin'
				}
			}
		});
	});

	it('switches back to the offline grid with no tiles', () => {
		const store = memoryBasemapStore('openstreetmap');
		expect(ChooseBasemap(store)('none')).toEqual({
			ok: true,
			value: { choice: 'none', tiles: null }
		});
		expect(store.saved).toBe('none');
	});

	it('rejects unknown providers and arbitrary tile URLs without saving', () => {
		const store = memoryBasemapStore('none');
		for (const choice of ['https://tiles.example/{z}/{x}/{y}.png', 'OpenStreetMap', '', null, 1]) {
			const chosen = ChooseBasemap(store)(choice);
			expect(chosen.ok).toBe(false);
		}
		expect(store.saved).toBe('none');
	});

	it('reports a storage failure instead of pretending the choice was saved', () => {
		const chosen = ChooseBasemap(memoryBasemapStore(null, 'quota exceeded'))('openstreetmap');
		expect(chosen).toEqual({ ok: false, error: 'quota exceeded' });
	});
});
