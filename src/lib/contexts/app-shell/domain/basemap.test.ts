// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import {
	BASEMAP_CHOICES,
	DEFAULT_BASEMAP,
	OPENSTREETMAP,
	isBasemapChoice,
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
});
