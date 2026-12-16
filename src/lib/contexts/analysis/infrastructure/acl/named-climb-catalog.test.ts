// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import {
	namedPackIntersects,
	parseNamedClimbManifest,
	parseNamedClimbPack
} from './named-climb-catalog';
import {
	namedCatalogBBox,
	namedCatalogBoxesIntersect
} from '../../domain/terrain/namedCatalog';

describe('named climb catalog ACL', () => {
	it('parses packs and manifest values', () => {
		const entry = {
			id: 'osm:test',
			name: 'Test',
			aliases: [],
			country: 'BE',
			checkpoints: [
				{ lat: 50.77, lng: 3.88 },
				{ lat: 50.78, lng: 3.89 }
			],
			lengthM: 1000,
			source: 'osm',
			licence: 'ODbL-1.0'
		};
		expect(parseNamedClimbPack([entry]).ok).toBe(true);

		const manifest = {
			format: 1,
			version: '2',
			packs: [
				{
					country: 'BE',
					file: 'be.json.gz',
					hash: 'hash',
					bytes: 10,
					count: 1,
					bbox: { south: 50.77, west: 3.88, north: 50.78, east: 3.89 }
				}
			]
		};
		expect(parseNamedClimbManifest(manifest).ok).toBe(true);
		expect(
			namedPackIntersects(
				{ south: 50.77, west: 3.88, north: 50.78, east: 3.89 },
				{ south: 50.775, west: 3.885, north: 50.785, east: 3.895 }
			)
		).toBe(true);
	});

	it('rejects malformed manifest values', () => {
		expect(parseNamedClimbPack([{}]).ok).toBe(false);
		expect(parseNamedClimbManifest(null)).toEqual({
			ok: false,
			error: 'manifest is not an object'
		});
		expect(parseNamedClimbManifest({ format: 2 })).toEqual({
			ok: false,
			error: 'manifest format or version is invalid'
		});
		expect(parseNamedClimbManifest({ format: 1, version: '2', packs: null })).toEqual({
			ok: false,
			error: 'manifest packs are missing'
		});
		expect(
			parseNamedClimbManifest({
				format: 1,
				version: '2',
				packs: [{ country: 'BE', file: 'be.json.gz' }]
			})
		).toEqual({ ok: false, error: 'manifest pack is invalid' });
		expect(
			parseNamedClimbManifest({
				format: 1,
				version: '2',
				packs: [
					{
						country: 'BE',
						file: 'be.json.gz',
						hash: 'hash',
						bytes: 10,
						count: 1,
						bbox: { south: 50.77 }
					}
				]
			})
		).toEqual({ ok: false, error: 'manifest pack is invalid' });
	});

	it('computes catalog boxes and intersections', () => {
		expect(namedCatalogBBox([])).toBeNull();
		expect(
			namedCatalogBBox([
				{ lat: 50.77, lng: 3.88 },
				{ lat: 50.78, lng: 3.89 }
			])
		).toEqual({ south: 50.77, west: 3.88, north: 50.78, east: 3.89 });
		expect(
			namedCatalogBoxesIntersect(
				{ south: 50.77, west: 3.88, north: 50.78, east: 3.89 },
				{ south: 50.775, west: 3.885, north: 50.785, east: 3.895 }
			)
		).toBe(true);
		expect(
			namedCatalogBoxesIntersect(
				{ south: 50.77, west: 3.88, north: 50.78, east: 3.89 },
				{ south: 51, west: 4, north: 51.1, east: 4.1 }
			)
		).toBe(false);
	});
});
