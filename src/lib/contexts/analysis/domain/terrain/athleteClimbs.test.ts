// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import type { LatLng } from '$lib/shared-kernel/value-objects';
import {
	ATHLETE_CHECKPOINT_SPACING_M,
	ATHLETE_CLIMB_NAME_MAX,
	athleteCatalogEntry,
	cleanClimbName,
	nameClimb
} from './athleteClimbs';
import type { TerrainPoint } from './climbs';
import { haversineMetres } from '$lib/shared-kernel/distance';
import { matchNamedClimbs } from './namedClimbs';
import type { StoredClimb } from './rows';

const M_PER_DEGREE = (Math.PI * 6_371_000) / 180;
const LAT0 = 50.8;
/** A point `north` and `east` metres from the origin. */
const at = (north: number, east = 0): LatLng => ({
	lat: LAT0 + north / M_PER_DEGREE,
	lng: 4 + east / (M_PER_DEGREE * Math.cos((LAT0 * Math.PI) / 180))
});

/** A 1 km climb due north with a bend, stored as a coarse display polyline. */
const climbPath = [at(0), at(300), at(500, 150), at(700, 150), at(1000, 0)];

const climb = (overrides: Partial<StoredClimb> = {}): StoredClimb => ({
	id: 'track-1:10-110',
	trackId: 'track-1',
	groupId: 'group-a',
	startIdx: 10,
	endIdx: 110,
	startM: 0,
	endM: 1000,
	lengthM: 1080,
	gain: 70,
	loss: 0,
	avgGrade: 6.5,
	steepest100: null,
	steepest500: null,
	steepest1000: null,
	fiets: 0.5,
	category: 'Cat 4',
	polyline: climbPath,
	...overrides
});

/** Fixes every 10 m along the path, each shifted `offset(north)` metres east. */
function ride(
	path: readonly LatLng[],
	offset: (index: number) => number = () => 0
): TerrainPoint[] {
	const fixes: TerrainPoint[] = [];
	for (let i = 1; i < path.length; i++) {
		const legs = Math.max(1, Math.round(haversineMetres(path[i - 1], path[i]) / 10));
		for (let s = i === 1 ? 0 : 1; s <= legs; s++) {
			const t = s / legs;
			const point = {
				lat: path[i - 1].lat + (path[i].lat - path[i - 1].lat) * t,
				lng: path[i - 1].lng + (path[i].lng - path[i - 1].lng) * t
			};
			const shift = offset(fixes.length) / (M_PER_DEGREE * Math.cos((LAT0 * Math.PI) / 180));
			fixes.push({ lat: point.lat, lng: point.lng + shift, elevation: null });
		}
	}
	return fixes;
}

describe('cleanClimbName', () => {
	it('trims and collapses whitespace', () => {
		expect(cleanClimbName('  Bosberg \n  achterkant ')).toEqual({
			ok: true,
			value: 'Bosberg achterkant'
		});
	});

	it('refuses an empty, overlong or control-character name', () => {
		expect(cleanClimbName('   ').ok).toBe(false);
		expect(cleanClimbName('x'.repeat(ATHLETE_CLIMB_NAME_MAX + 1)).ok).toBe(false);
		expect(cleanClimbName('x'.repeat(ATHLETE_CLIMB_NAME_MAX)).ok).toBe(true);
		expect(cleanClimbName('Kluis\u0007berg').ok).toBe(false);
	});
});

describe('nameClimb', () => {
	it('names the group with a dense path from foot to top', () => {
		const named = nameClimb(climb(), ' Mijn helling ', 5_000);
		if (!named.ok) throw new Error(named.error);
		expect(named.value).toMatchObject({
			id: 'athlete:group-a',
			name: 'Mijn helling',
			groupId: 'group-a',
			sourceClimbId: 'track-1:10-110',
			lengthM: 1080,
			namedAt: 5_000
		});
		const { checkpoints } = named.value;
		expect(checkpoints[0]).toEqual(climbPath[0]);
		expect(checkpoints[checkpoints.length - 1]).toEqual(climbPath[climbPath.length - 1]);
		for (let i = 1; i < checkpoints.length; i++)
			expect(haversineMetres(checkpoints[i - 1], checkpoints[i])).toBeLessThanOrEqual(
				ATHLETE_CHECKPOINT_SPACING_M + 0.01
			);
	});

	it('groups pre-grouping rows by their own ID', () => {
		const named = nameClimb(climb({ groupId: undefined }), 'Solo', 1);
		expect(named).toMatchObject({ ok: true, value: { id: 'athlete:track-1:10-110' } });
	});

	it('renames without moving the path', () => {
		const first = nameClimb(climb(), 'Old', 1);
		if (!first.ok) throw new Error(first.error);
		const other = climb({ id: 'track-2:0-90', polyline: [at(0), at(1000)] });
		const renamed = nameClimb(other, 'New', 2, first.value);
		expect(renamed).toEqual({ ok: true, value: { ...first.value, name: 'New', namedAt: 2 } });
	});

	it('refuses a climb without a stored path', () => {
		expect(nameClimb(climb({ polyline: [at(0)] }), 'Hill', 1).ok).toBe(false);
	});
});

describe('matching an athlete-named climb', () => {
	const named = nameClimb(climb(), 'Mijn helling', 1);
	if (!named.ok) throw new Error(named.error);
	const catalog = [athleteCatalogEntry(named.value)];
	const road = [at(-200), ...climbPath, at(1200)];

	it('finds the ascent on another ride with GPS drift, and not the descent', () => {
		const drifting = ride(road, (index) => 20 * Math.sin(index / 7));
		const attempts = matchNamedClimbs(drifting, catalog);
		expect(attempts.map((attempt) => attempt.namedClimbId)).toEqual(['athlete:group-a']);
		expect(matchNamedClimbs([...drifting].reverse(), catalog)).toEqual([]);
	});

	it('lets a dense path miss a few checkpoints but not a different road', () => {
		const along = (index: number) => index * 10 - 200;
		// About 50 m of a 1,080 m path ridden 70 m off the line: under 10% missed.
		const detour = ride(road, (index) => (along(index) > 400 && along(index) < 450 ? 70 : 0));
		expect(matchNamedClimbs(detour, catalog)).toHaveLength(1);
		// About 300 m on a parallel road: far more than 10% missed.
		const parallel = ride(road, (index) => (along(index) > 300 && along(index) < 600 ? 120 : 0));
		expect(matchNamedClimbs(parallel, catalog)).toEqual([]);
	});
});
