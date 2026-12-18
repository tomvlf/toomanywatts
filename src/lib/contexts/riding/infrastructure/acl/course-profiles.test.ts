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
		climb: async (climbId) => ok({ climbId, name: 'Muur', lengthM: 10, points })
	}).load;
	expect(await load({ kind: 'route', id: 'r' })).toEqual({
		ok: true,
		value: { source: { kind: 'route', id: 'r' }, name: 'Unnamed route', lengthM: 10, points }
	});
	expect(await load({ kind: 'climb', id: 'c' })).toMatchObject({
		ok: true,
		value: { name: 'Muur' }
	});
});

it('passes a refusal through unchanged', async () => {
	const load = courseProfiles({
		route: async () => err('This route has no elevation to ride.'),
		climb: async () => err('This climb is no longer stored.')
	}).load;
	expect(await load({ kind: 'route', id: 'r' })).toEqual(
		err('This route has no elevation to ride.')
	);
	expect(await load({ kind: 'climb', id: 'c' })).toEqual(err('This climb is no longer stored.'));
});
