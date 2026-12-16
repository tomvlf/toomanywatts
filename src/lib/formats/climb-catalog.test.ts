// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import {
	catalogBBox,
	catalogBoxesIntersect,
	parseClimbCatalogEntries
} from './climb-catalog';

const entry = {
	id: 'osm:muur',
	name: 'Muur van Geraardsbergen',
	aliases: ['Mur de Grammont'],
	variant: 'Oudeberg',
	country: 'BE',
	checkpoints: [
		{ lat: 50.7717, lng: 3.8881 },
		{ lat: 50.7725, lng: 3.8909 }
	],
	lengthM: 1070,
	published: { gainM: 70, avgGrade: 6.5, maxGrade: 20 },
	wikidata: 'Q110540',
	source: 'osm' as const,
	licence: 'ODbL-1.0' as const
};

describe('climb catalog format', () => {
	it('validates entries and rejects duplicate IDs', () => {
		expect(parseClimbCatalogEntries([entry])).toEqual({ ok: true, value: [entry] });
		expect(parseClimbCatalogEntries([entry, entry]).ok).toBe(false);
		expect(parseClimbCatalogEntries([{ ...entry, checkpoints: [] }]).ok).toBe(false);
	});

	it('calculates and intersects geographic boxes', () => {
		const a = catalogBBox([
			{ lat: 50.77, lng: 3.88 },
			{ lat: 50.78, lng: 3.89 }
		]);
		const b = catalogBBox([
			{ lat: 50.775, lng: 3.885 },
			{ lat: 50.785, lng: 3.895 }
		]);
		expect(a).not.toBeNull();
		expect(b).not.toBeNull();
		expect(catalogBoxesIntersect(a!, b!)).toBe(true);
		expect(catalogBBox([])).toBeNull();
	});
});
