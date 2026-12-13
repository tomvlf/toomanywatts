// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import { OPENSTREETMAP } from '../../domain/basemap';
import { memoryBasemapStore } from '../../domain/memory';
import { readBasemap } from './basemap';

describe('readBasemap', () => {
	it('defaults to the offline grid when nothing was chosen', () => {
		expect(readBasemap(memoryBasemapStore())()).toEqual({
			ok: true,
			value: { choice: 'none', tiles: null }
		});
	});

	it('returns a copy of the provider, never the frozen domain constant', () => {
		const found = readBasemap(memoryBasemapStore('openstreetmap'))();
		if (!found.ok) throw Error(found.error);
		expect(found.value.tiles).toEqual(OPENSTREETMAP);
		expect(found.value.tiles).not.toBe(OPENSTREETMAP);
	});

	it('passes a storage failure through', () => {
		expect(readBasemap(memoryBasemapStore(null, 'blocked'))()).toEqual({
			ok: false,
			error: 'blocked'
		});
	});
});
