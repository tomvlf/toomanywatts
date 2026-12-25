// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import { atlasAreas, joinAtlas, plainWords, shapeClimb, type ClimbFacts } from './atlas';

const facts = <Name extends string | null>(
	id: string,
	name: Name,
	more = {}
): ClimbFacts<Name> => ({
	id,
	name,
	side: null,
	aliases: [],
	category: null,
	lengthM: 2000,
	gainM: 100,
	gainSampled: false,
	maxGrade: null,
	heights: null,
	road: [
		{ lat: 50.79, lng: 3.6 },
		{ lat: 50.8, lng: 3.6 }
	],
	...more
});
const rides = (count: number, bestMs: number | null = null) => ({
	rides: count,
	bestMs,
	lastMs: null
});

describe('one climb prepared', () => {
	it('works out grade, category, area and words, and never a zero for an unknown gain', () => {
		const known = shapeClimb(
			facts('v', 'Mont Ventoux', { side: 'from Bédoin', lengthM: 21_000, gainM: 1600 })
		);
		expect(known).toMatchObject({ category: 'HC', area: { id: 'flanders' } });
		expect(known.avgGrade).toBeCloseTo(7.62, 2);
		expect(known.words).toBe('mont ventoux from bedoin flemish ardennes hc');
		const unknown = shapeClimb(facts('u', 'Unknown', { gainM: null }));
		expect(unknown).toMatchObject({ avgGrade: null, category: null, gainM: null });
		expect(plainWords('L’Alpe d’Huez')).toBe('lalpe dhuez');
	});

	it('keeps the published category, and has no area in open sea', () => {
		const climb = shapeClimb(
			facts('s', 'Sea', {
				category: 'Cat 1',
				road: [
					{ lat: 0, lng: 0 },
					{ lat: 0.01, lng: 0 }
				]
			})
		);
		expect(climb).toMatchObject({ category: 'Cat 1', area: null });
		expect(climb.box.south).toBeGreaterThan(climb.box.north);
	});
});

describe('one list of climbs', () => {
	const catalog = [shapeClimb(facts('pater', 'Paterberg')), shapeClimb(facts('kop', 'Koppenberg'))];

	it('lists a ridden catalog climb once, with its detected ascent', () => {
		const joined = joinAtlas(catalog, new Map([['pater', rides(3, 90_000)]]), [
			{ climbId: 'c1', namedClimbId: 'pater', facts: facts('group:1', 'Paterberg'), ...rides(1) },
			{ climbId: 'c2', namedClimbId: 'pater', facts: facts('group:2', 'Paterberg'), ...rides(2) }
		]);
		expect(joined.map(({ id }) => id)).toEqual(['pater', 'kop']);
		expect(joined[0]).toMatchObject({ rides: 3, bestMs: 90_000, climbId: 'c2', own: false });
		expect(joined[1]).toMatchObject({ rides: 0, bestMs: null, climbId: null });
	});

	it('counts a catalog climb as ridden without a detected hill', () => {
		const [climb] = joinAtlas(catalog, new Map([['pater', rides(1)]]), []);
		expect(climb).toMatchObject({ rides: 1, bestMs: null, climbId: null });
	});

	it('keeps hills of the athlete’s own, named or not, and all of them without a catalog', () => {
		const hills = [
			{ climbId: 'c1', namedClimbId: null, facts: facts('group:1', 'My hill'), ...rides(2) },
			{ climbId: 'c2', namedClimbId: null, facts: facts('group:2', null), ...rides(1) },
			{ climbId: 'c3', namedClimbId: 'pater', facts: facts('group:3', 'Paterberg'), ...rides(1) }
		];
		expect(joinAtlas(catalog, new Map(), hills).map(({ id, own }) => [id, own])).toEqual([
			['pater', false],
			['kop', false],
			['group:1', true],
			['group:2', true]
		]);
		expect(joinAtlas([], new Map(), hills).map(({ id, own }) => [id, own])).toEqual([
			['group:1', true],
			['group:2', true],
			['group:3', false]
		]);
	});

	it('puts the areas ridden in first, then the ones with the most climbs', () => {
		const climb = (id: string, lat: number, lng: number) =>
			shapeClimb(
				facts(id, id, {
					road: [
						{ lat: lat - 0.01, lng },
						{ lat, lng }
					]
				})
			);
		const all = joinAtlas(
			[climb('a', 43, 0), climb('b', 43, 0.1), climb('c', 50.8, 3.6), climb('sea', 0, 0)],
			new Map([['c', rides(4)]]),
			[]
		);
		expect(atlasAreas(all)).toEqual([
			{ id: 'flanders', name: 'Flemish Ardennes', climbs: 1, rides: 4 },
			{ id: 'pyrenees', name: 'Pyrenees', climbs: 2, rides: 0 }
		]);
	});
});
