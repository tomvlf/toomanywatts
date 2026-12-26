// SPDX-License-Identifier: Apache-2.0
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { expect, it } from 'vitest';
import { decodeClimbMap } from '$lib/formats/climb-map';
import { err, ok } from '$lib/shared-kernel/types';
import { memoryClimbAtlas, type CatalogClimb } from '../../domain/terrain/atlas';
import { getCatalogClimbRideProfile } from './climb-ride-profile';

/** The climbs exactly as the app downloads them. */
function shipped(): CatalogClimb[] {
	const manifest = JSON.parse(readFileSync('static/climbs/manifest.json', 'utf8'));
	const file = gunzipSync(readFileSync(`static/climbs/${manifest.map}`)).toString();
	const climbs = decodeClimbMap(JSON.parse(file));
	if (!climbs.ok) throw new Error(climbs.error);
	return climbs.value.map(
		(climb) =>
			({
				...climb,
				heights: climb.heights && Int16Array.from(climb.heights)
			}) as unknown as CatalogClimb
	);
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
