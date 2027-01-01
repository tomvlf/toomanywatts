// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import { err } from '$lib/shared-kernel/types';
import {
	type AthleteNamedClimb,
	type NamedClimbCatalogEntry,
	type NamedClimbCatalogPort
} from '../../domain/ports';
import { memoryAthleteClimbRepository, memoryNamedClimbCatalog } from '../../domain/memory';
import { withAthleteClimbs } from './athlete-named-catalog';

const shipped: NamedClimbCatalogEntry = {
	id: 'osm:test',
	name: 'Test climb',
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

const own: AthleteNamedClimb = {
	id: 'athlete:g',
	name: 'Kerkhofstraat',
	groupId: 'g',
	sourceClimbId: 't1:0-50',
	checkpoints: [
		{ lat: 51, lng: 4 },
		{ lat: 51.004, lng: 4 }
	],
	lengthM: 450,
	namedAt: 1
};

const box = { south: 50, west: 3, north: 52, east: 5 };

describe('withAthleteClimbs', () => {
	it('adds the athlete names to the shipped catalog, without a licence', async () => {
		const catalog = withAthleteClimbs(
			memoryNamedClimbCatalog([shipped]),
			memoryAthleteClimbRepository([own])
		);
		const forTrack = await catalog.forTrack(box);
		expect(forTrack).toMatchObject({
			ok: true,
			value: [
				{ id: 'osm:test' },
				{ id: 'athlete:g', name: 'Kerkhofstraat', source: 'athlete', licence: null }
			]
		});
		expect(await catalog.list()).toEqual(forTrack);
	});

	it('keeps an unchanged entry identical, so the worker does not receive it again', async () => {
		const repository = memoryAthleteClimbRepository([own]);
		const catalog = withAthleteClimbs(memoryNamedClimbCatalog(), repository);
		const first = await catalog.forTrack(box);
		const second = await catalog.forTrack(box);
		if (!first.ok || !second.ok) throw new Error('catalog failed');
		expect(second.value[0]).toBe(first.value[0]);
		await repository.save({ ...own, name: 'Renamed', namedAt: 2 });
		const third = await catalog.forTrack(box);
		if (!third.ok) throw new Error('catalog failed');
		expect(third.value[0]).not.toBe(first.value[0]);
		expect(third.value[0].name).toBe('Renamed');
	});

	it('keeps an unavailable pack an error rather than a partial catalog', async () => {
		const offline: NamedClimbCatalogPort = {
			forTrack: async () => err('Named-climb catalog unavailable (offline).'),
			list: async () => err('Named-climb catalog unavailable (offline).'),
			describe: async () => err('Named-climb catalog unavailable (offline).')
		};
		const catalog = withAthleteClimbs(offline, memoryAthleteClimbRepository([own]));
		expect(await catalog.forTrack(box)).toMatchObject({ ok: false });
		expect(await catalog.list()).toMatchObject({ ok: false });
		expect(await catalog.describe()).toMatchObject({ ok: false });
	});

	it('describes the shipped catalog as it is, without the athlete’s own names', async () => {
		const catalog = withAthleteClimbs(
			memoryNamedClimbCatalog([shipped], { version: 'abc123', count: 2407, packs: 9 }),
			memoryAthleteClimbRepository([own])
		);
		expect(await catalog.describe()).toEqual({
			ok: true,
			value: { version: 'abc123', count: 2407, packs: 9 }
		});
	});
});
