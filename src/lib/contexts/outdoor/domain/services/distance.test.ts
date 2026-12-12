// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import { haversineMetres } from './distance';

it('measures surface distance without elevation and stays symmetric', () => {
	const a = { lat: 50.93, lng: 3.07 };
	const b = { lat: 50.94, lng: 3.08 };
	expect(haversineMetres(a, b)).toBeGreaterThan(1300);
	expect(haversineMetres(a, b)).toBeLessThan(1500);
	expect(haversineMetres(a, b)).toBeCloseTo(haversineMetres(b, a), 9);
	expect(haversineMetres(a, a)).toBe(0);
	// One degree of longitude at the equator is about 111.19 km, not 111.32 (meridian) km.
	expect(haversineMetres({ lat: 0, lng: 0 }, { lat: 0, lng: 1 })).toBeCloseTo(111_195, -2);
});
