// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import type { AtlasClimb } from '../../../application/dto';
import { joinAtlas, shapeClimb } from '../../../domain/terrain/atlas';
import { findClimbs, type Find } from './all-climbs';
import { countHere, factsOf, nameOf, riddenOf } from './words';

const climb = (id: string, side: string | null, more = {}) =>
	shapeClimb({
		id,
		name: id,
		side,
		aliases: [],
		category: null,
		lengthM: 21_000,
		gainM: 1600,
		gainSampled: false,
		maxGrade: null,
		heights: null,
		road: [
			{ lat: 44.1, lng: 5.2 },
			{ lat: 44.17, lng: 5.28 }
		],
		...more
	});
const rode = (lastMs: number | null, rides = 1) => ({ rides, bestMs: null, lastMs });
const climbs: AtlasClimb[] = joinAtlas(
	[
		climb('Mont Ventoux', 'from Bédoin'),
		climb('Coll dels Reis', 'from Sa Calobra', { lengthM: 9400, gainM: 670 }),
		climb('Cauberg', null, { lengthM: 1200, gainM: null }),
		climb('Paterberg', null, { lengthM: 400, gainM: 45 }),
		climb('Koppenberg', null, { lengthM: 600, gainM: 64 })
	],
	new Map([
		['Coll dels Reis', rode(null, 3)],
		['Cauberg', rode(5)]
	]),
	[],
	new Set(['Paterberg', 'Cauberg'])
);
const find = (more: Partial<Find>) =>
	findClimbs(climbs, { text: '', tab: 'all', sort: 'high', ...more }).map(({ id }) => id);

it('finds a climb by part of its name, its side or its category, without accents', () => {
	expect(find({ text: 'bedoin' })).toEqual(['Mont Ventoux']);
	expect(find({ text: 'Calobra sa' })).toEqual(['Coll dels Reis']);
	expect(find({ text: 'hc', tab: 'yours' })).toEqual(['Mont Ventoux']);
	expect(find({ text: 'nowhere' })).toEqual([]);
});

it('splits what was ridden from what is left, and puts the unknown last', () => {
	expect(find({ tab: 'yours', sort: 'recent' })).toEqual(['Cauberg', 'Coll dels Reis']);
	expect(find({ sort: 'steep' }).at(-1)).toBe('Cauberg');
	expect(find({ sort: 'name' })[0]).toBe('Cauberg');
	expect(find({ sort: 'often' })[0]).toBe('Coll dels Reis');
});

it('puts the climbs on the list first among those to ride, and nowhere else', () => {
	expect(find({ tab: 'open' })).toEqual(['Paterberg', 'Mont Ventoux', 'Koppenberg']);
	expect(find({ tab: 'open', sort: 'name' })).toEqual(['Paterberg', 'Koppenberg', 'Mont Ventoux']);
	expect(find({ text: 'berg', sort: 'high' })).toEqual(['Koppenberg', 'Paterberg', 'Cauberg']);
	expect(find({ tab: 'all' })[0]).toBe('Mont Ventoux');
});

it('says what is in view in words', () => {
	expect([countHere(0), countHere(1), countHere(2407)]).toEqual([
		'No climbs here',
		'1 climb here',
		'2,407 climbs here'
	]);
	expect(riddenOf(climbs)).toBe('2 of 5 ridden');
	expect(riddenOf(climbs.slice(0, 1))).toBe('Not ridden yet');
	expect(factsOf(climbs[0])).toBe('21 km, 7.6%, from Bédoin');
	expect(factsOf(climbs[2])).toBe('1.2 km');
	expect(nameOf({ name: null })).toBe('Unnamed climb');
});
