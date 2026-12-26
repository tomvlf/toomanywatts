// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import { err, ok } from '$lib/shared-kernel/types';
import { courseProfiles } from './course-profiles';

const points = [
	{ d: 0, alt: 10, grade: 2 },
	{ d: 10, alt: 10.2, grade: 2 }
];

it('maps a route and a climb into one course shape', async () => {
	const load = courseProfiles({
		route: async (routeId) => ok({ routeId, name: null, lengthM: 10, points }),
		climb: async (climbId) => ok({ climbId, name: 'Muur', lengthM: 10, points }),
		'catalog-climb': async (climbId) => ok({ climbId, name: 'Ventoux', lengthM: 10, points }),
		activity: async (activityId) =>
			ok({ activityId, name: null, recordedAt: Date.UTC(2027, 1, 4, 12), lengthM: 10, points })
	}).load;
	expect(await load({ kind: 'route', id: 'r' })).toEqual({
		ok: true,
		value: { source: { kind: 'route', id: 'r' }, name: 'Unnamed route', lengthM: 10, points }
	});
	expect(await load({ kind: 'climb', id: 'c' })).toMatchObject({
		ok: true,
		value: { name: 'Muur' }
	});
	expect(await load({ kind: 'catalog-climb', id: 'v' })).toMatchObject({
		ok: true,
		value: { source: { kind: 'catalog-climb', id: 'v' }, name: 'Ventoux' }
	});
	expect(await load({ kind: 'activity', id: 'a' })).toMatchObject({
		ok: true,
		value: { source: { kind: 'activity', id: 'a' }, name: 'Ride, 4 Feb 2027' }
	});
});

it('cuts the asked part out of a road, and refuses one that is too short', async () => {
	const long = Array.from({ length: 101 }, (_, i) => ({ d: i * 10, alt: i, grade: 10 }));
	const unused = async () => err('Not asked.');
	const { load } = courseProfiles({
		route: async (routeId) => ok({ routeId, name: 'Loop', lengthM: 1000, points: long }),
		climb: unused,
		'catalog-climb': unused,
		activity: unused
	});
	const part = { fromM: 200, toM: 800 };
	expect(await load({ kind: 'route', id: 'r', part })).toMatchObject({
		ok: true,
		value: { source: { kind: 'route', id: 'r', part }, name: 'Loop, 0.2 to 0.8 km', lengthM: 600 }
	});
	expect((await load({ kind: 'route', id: 'r', part: { fromM: 200, toM: 300 } })).ok).toBe(false);
});

it('passes a refusal through unchanged', async () => {
	const load = courseProfiles({
		route: async () => err('This route has no elevation to ride.'),
		climb: async () => err('This climb is no longer stored.'),
		'catalog-climb': async () => err('The heights of this climb are unknown.'),
		activity: async () => err('This activity is no longer stored.')
	}).load;
	expect(await load({ kind: 'route', id: 'r' })).toEqual(
		err('This route has no elevation to ride.')
	);
	expect(await load({ kind: 'climb', id: 'c' })).toEqual(err('This climb is no longer stored.'));
});
