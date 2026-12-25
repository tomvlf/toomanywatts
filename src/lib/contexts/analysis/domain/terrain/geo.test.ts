// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import { haversineMetres } from '$lib/shared-kernel/distance';
import { pointToPolylineMetres, pointToSegmentMetres } from './geo';

/** Degrees of latitude per metre for the mean earth radius; the same at every latitude. */
const northDegrees = (metres: number) => (metres * 180) / (Math.PI * 6_371_000);
/** Degrees of longitude per metre at a latitude, where meridians are cos(lat) closer. */
const eastDegreesAt = (lat: number, metres: number) =>
	northDegrees(metres) / Math.cos((lat * Math.PI) / 180);

describe('pointToSegmentMetres', () => {
	const lat = 51;
	// A 200 m east-west leg at 51°N.
	const west = { lat, lng: 4 };
	const east = { lat, lng: 4 + eastDegreesAt(lat, 200) };

	it('measures a point 30 m due north of an east-west leg at 51°N as ~30 m', () => {
		const point = { lat: lat + northDegrees(30), lng: 4 + eastDegreesAt(lat, 100) };
		expect(pointToSegmentMetres(point, west, east)).toBeCloseTo(30, 1);
		expect(pointToPolylineMetres(point, [west, east])).toBeCloseTo(30, 1);
	});

	it('measures a point 30 m due east of a north-south leg at 51°N as ~30 m', () => {
		const south = { lat, lng: 4 };
		const north = { lat: lat + northDegrees(200), lng: 4 };
		const point = { lat: lat + northDegrees(100), lng: 4 + eastDegreesAt(lat, 30) };
		expect(pointToSegmentMetres(point, south, north)).toBeCloseTo(30, 1);
	});

	it('agrees with the haversine distance to the nearest end in every direction', () => {
		for (const bearing of [0, 45, 90, 135, 180, 225, 270, 315]) {
			const rad = (bearing * Math.PI) / 180;
			const point = {
				lat: lat + northDegrees(25 * Math.cos(rad)),
				lng: 4 + eastDegreesAt(lat, 25 * Math.sin(rad))
			};
			// A zero-length leg and a leg pointing away both measure to the start.
			const away = { lat: lat - northDegrees(50), lng: 4 - eastDegreesAt(lat, 50) };
			const reference = haversineMetres(point, west);
			expect(pointToSegmentMetres(point, west, west)).toBeCloseTo(reference, 6);
			if (bearing < 180 && bearing > 0) {
				expect(pointToSegmentMetres(point, west, away) / reference).toBeCloseTo(1, 2);
			}
		}
	});
});
