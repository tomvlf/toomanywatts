// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import {
	BASEMAP_CHOICES,
	DEFAULT_BASEMAP,
	OPENSTREETMAP,
	isBasemapChoice,
	isCacheableTileUrl,
	tileProviderFor
} from './basemap';

describe('basemap', () => {
	it('is off by default', () => {
		expect(DEFAULT_BASEMAP).toBe('none');
		expect(tileProviderFor(DEFAULT_BASEMAP)).toBeNull();
	});

	it('serves every provider over https from the host it discloses', () => {
		for (const choice of BASEMAP_CHOICES) {
			const provider = tileProviderFor(choice);
			if (!provider) continue;
			const url = new URL(provider.url.replace(/\{[xyz]\}/g, '0'));
			expect(url.protocol).toBe('https:');
			expect(url.hostname).toBe(provider.host);
		}
		expect(tileProviderFor('openstreetmap')).toBe(OPENSTREETMAP);
		expect(Object.isFrozen(OPENSTREETMAP)).toBe(true);
	});

	it('accepts only the closed list of choices', () => {
		expect(isBasemapChoice('openstreetmap')).toBe(true);
		expect(isBasemapChoice('none')).toBe(true);
		expect(isBasemapChoice('toString')).toBe(false);
		expect(isBasemapChoice(undefined)).toBe(false);
	});

	it('caches only plain OpenStreetMap tile addresses', () => {
		expect(isCacheableTileUrl('https://tile.openstreetmap.org/15/16754/10974.png')).toBe(true);
		for (const url of [
			'http://tile.openstreetmap.org/1/0/0.png',
			'https://a.tile.openstreetmap.org/1/0/0.png',
			'https://tile.openstreetmap.org.evil.example/1/0/0.png',
			'https://tile.openstreetmap.org/1/0/0.png?track=abc',
			'https://tile.openstreetmap.org/1/0/0.jpg',
			'https://tile.openstreetmap.org/api/0.6/map',
			'https://www.openstreetmap.org/copyright',
			'not a url'
		])
			expect(isCacheableTileUrl(url)).toBe(false);
	});
});
