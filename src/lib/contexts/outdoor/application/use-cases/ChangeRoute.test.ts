// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import type { Route } from '../../domain/model';
import { memoryRouteRepository } from '../../domain/memory';
import { RemoveRoute, RenameRoute } from './ChangeRoute';

const route: Route = {
	id: 'r1',
	name: 'activity_123',
	sport: 'ride',
	segments: [[{ lat: 51, lng: 4, alt: 10, time: null }]]
};

it('gives a route another name and keeps the road', async () => {
	const routes = memoryRouteRepository([route]);
	expect(await RenameRoute(routes)('r1', '  Kemmel loop ')).toEqual({ ok: true, value: undefined });
	expect(await routes.get('r1')).toEqual({ ...route, name: 'Kemmel loop' });
});

it('refuses an empty name and a route that is gone', async () => {
	const routes = memoryRouteRepository([route]);
	expect(await RenameRoute(routes)('r1', '   ')).toMatchObject({ ok: false });
	expect(await RenameRoute(routes)('other', 'Name')).toEqual({
		ok: false,
		error: 'This route is no longer stored.'
	});
	expect(await routes.list()).toEqual([route]);
});

it('removes only the chosen route', async () => {
	const routes = memoryRouteRepository([route, { ...route, id: 'r2' }]);
	expect((await RemoveRoute(routes)('r1')).ok).toBe(true);
	expect((await routes.list()).map(({ id }) => id)).toEqual(['r2']);
	expect((await RemoveRoute(routes)('r1')).ok).toBe(true);
});

it('answers in words when storage fails', async () => {
	const broken = { ...memoryRouteRepository([]), get: () => Promise.reject(new Error('closed')) };
	expect(await RenameRoute(broken)('r1', 'Name')).toEqual({
		ok: false,
		error: 'Cannot rename the route: closed'
	});
});
