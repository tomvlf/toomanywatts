// SPDX-License-Identifier: Apache-2.0
import { readdirSync, readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { parseClimbCatalogEntries } from '$lib/formats/climb-catalog';
import { splitSide } from '$lib/formats/climb-map';
import { err, ok } from '$lib/shared-kernel/types';
import { type CatalogClimb } from '../../domain/terrain/atlas';
import { memoryClimbAtlas } from '../../domain/terrain/memory';
import { getCatalogClimbRideProfile } from './climb-ride-profile';

const DATA = 'src/lib/contexts/analysis/data';
const read = (path: string) => JSON.parse(readFileSync(`${DATA}/${path}`, 'utf8'));

/**
 * Every climb of the app with its heights, from the files in the repository. The files the app downloads
 * are made from these during a build, so they are not there on a fresh copy.
 */
function shipped(): CatalogClimb[] {
	const heights: Record<string, number[]> = read('climb-heights.json');
	return readdirSync(`${DATA}/climbs`)
		.filter((name) => /^[a-z]{2}\.json$/.test(name))
		.flatMap((name) => {
			const entries = parseClimbCatalogEntries(read(`climbs/${name}`));
			if (!entries.ok) throw new Error(`${name}: ${entries.error}`);
			return entries.value;
		})
		.map((entry) => {
			const known = heights[entry.id];
			return {
				id: entry.id,
				...(entry.variant ? { name: entry.name, side: entry.variant } : splitSide(entry.name)),
				lengthM: Math.round(entry.lengthM),
				heights: known ? Int16Array.from(known) : null
			} as unknown as CatalogClimb;
		});
}
const climbs = shipped();
const load = getCatalogClimbRideProfile(memoryClimbAtlas(ok(climbs)));

it('makes a road of every shipped climb with heights, never steeper than a trainer can go', async () => {
	const known = climbs.filter(({ heights }) => heights);
	expect(known.length).toBeGreaterThan(900);
	for (const { id, heights, lengthM } of known) {
		const road = await load(id);
		if (!road.ok) throw new Error(`${id}: ${road.error}`);
		const { points } = road.value;
		const steepest = points.reduce((most, { grade }) => Math.max(most, Math.abs(grade)), 0);
		expect(steepest, id).toBeLessThanOrEqual(40);
		expect(Math.abs(points[0].alt - heights![0] / 10), id).toBeLessThan(0.11);
		expect(Math.abs(points.at(-1)!.alt - heights!.at(-1)! / 10), id).toBeLessThan(0.11);
		expect(Math.abs(points.at(-1)!.d - lengthM), id).toBeLessThan(0.6);
	}
});

it('names the side, so two roads up one mountain stay apart', async () => {
	const ventoux = climbs.find(
		({ name, side }) => name === 'Mont Ventoux' && /doin/.test(side ?? '')
	);
	expect(await load(ventoux!.id)).toMatchObject({
		ok: true,
		value: { climbId: ventoux!.id, name: `Mont Ventoux, ${ventoux!.side}` }
	});
});

it('refuses a climb without heights, an unknown climb and an unreadable list', async () => {
	const bare = climbs.find(({ heights }) => !heights)!;
	expect(await load(bare.id)).toEqual(err('The heights of this climb are unknown.'));
	expect(await load('nowhere')).toEqual(err('This climb is no longer in the list of climbs.'));
	const offline = getCatalogClimbRideProfile(memoryClimbAtlas(err('offline')));
	expect(await offline(bare.id)).toEqual(err('offline'));
});
