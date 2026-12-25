// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import {
	HEIGHT_POINTS,
	decodeClimbGround,
	decodeClimbMap,
	encodeClimbGround,
	encodeClimbMap,
	splitSide,
	thinRoad,
	type MapClimb
} from './climb-map';

const climb: MapClimb = {
	id: 'tmw:test:hill',
	name: 'Hill',
	side: 'north side',
	aliases: ['Heuvel'],
	lengthM: 1234,
	gainM: 80,
	gainSampled: false,
	maxGrade: 12.5,
	category: '4',
	heights: Array.from({ length: HEIGHT_POINTS }, (_, i) => 1000 + i * 13),
	road: [
		{ lat: 50.123456, lng: 3.654321 },
		{ lat: 50.124001, lng: 3.655 },
		{ lat: 50.13, lng: -0.00001 }
	]
};
const through = (value: unknown) => JSON.parse(JSON.stringify(value));

describe('the climb map file', () => {
	it('gives the same climbs back, with points less than a metre off', () => {
		const back = decodeClimbMap(
			through(encodeClimbMap([climb, { ...climb, id: 'b', heights: null, gainM: null }]))
		);
		if (!back.ok) throw new Error(back.error);
		expect(back.value[0]).toMatchObject({ ...climb, road: expect.any(Array) });
		expect(back.value[1]).toMatchObject({ heights: null, gainM: null });
		back.value[0].road.forEach((point, i) => {
			expect(Math.abs(point.lat - climb.road[i].lat) * 111_320).toBeLessThan(1);
			expect(Math.abs(point.lng - climb.road[i].lng) * 111_320).toBeLessThan(1);
		});
	});

	it('refuses a file with one broken row, and says where', () => {
		const file = through(encodeClimbMap([climb, climb]));
		file.climbs[1][9] = [1, 2, 3];
		const back = decodeClimbMap(file);
		expect(back.ok).toBe(false);
		if (!back.ok) expect(back.error).toContain('climbs.1.9');
		expect(decodeClimbMap(null).ok).toBe(false);
		expect(decodeClimbMap({ format: 2, climbs: [] }).ok).toBe(false);
	});
});

it('gives the ground back', () => {
	const ground = {
		land: [[3.1, 50.2, 3.2, 50.3, 3.3, 50.1]],
		rivers: [[4, 50, 4.5, 50.5]],
		towns: [{ name: 'Gent', lat: 51.054, lng: 3.725, big: true }]
	};
	expect(decodeClimbGround(through(encodeClimbGround(ground)))).toEqual({
		ok: true,
		value: ground
	});
	expect(decodeClimbGround({ format: 1, land: [[1, 2, 3]], rivers: [], towns: [] }).ok).toBe(false);
});

it('reads the side out of a name that ends in a direction', () => {
	expect(splitSide('Rosier-north')).toEqual({ name: 'Rosier', side: 'north side' });
	expect(splitSide('Grote Konigsbelt-zuid')).toEqual({
		name: 'Grote Konigsbelt',
		side: 'south side'
	});
	expect(splitSide('Rote Lache-north-west')).toEqual({
		name: 'Rote Lache',
		side: 'north-west side'
	});
	expect(splitSide('Roche-aux-Faucons')).toEqual({ name: 'Roche-aux-Faucons', side: null });
	expect(splitSide('Oost')).toEqual({ name: 'Oost', side: null });
});

it('thins a road to the points that shape it, ends included', () => {
	const road = [
		{ lat: 50, lng: 4 },
		{ lat: 50.001, lng: 4.00001 },
		{ lat: 50.002, lng: 4 },
		{ lat: 50.002, lng: 4.01 }
	];
	expect(thinRoad(road, 20)).toEqual([road[0], road[2], road[3]]);
});
