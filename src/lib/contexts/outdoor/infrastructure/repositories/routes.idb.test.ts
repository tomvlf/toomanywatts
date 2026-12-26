// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import { err } from '$lib/shared-kernel/types';
import type { RecordStorePort } from '../../../persistence/domain/ports';
import type { LegacyRouteRow, Route, StoredRoute } from '../../domain/model';
import { routeRepository } from './routes.idb';
import { encodeRoute } from '../acl/polyline';

function memoryStore(rows: StoredRoute[] = []): RecordStorePort<StoredRoute> {
	return {
		list: async () => [...rows],
		listAfter: async (after, limit) =>
			rows
				.filter((row) => after === null || row.id > after)
				.sort((a, b) => (a.id < b.id ? -1 : 1))
				.slice(0, limit),
		get: async (id) => rows.find((row) => row.id === id),
		putAll: async (updates) => {
			for (const row of updates) {
				const index = rows.findIndex((existing) => existing.id === row.id);
				if (index === -1) rows.push(row);
				else rows[index] = row;
			}
		},
		remove: async (id) => {
			const index = rows.findIndex((row) => row.id === id);
			if (index !== -1) rows.splice(index, 1);
		}
	};
}

const route = (): Route => ({
	id: 'route',
	name: 'Canal loop',
	sport: 'ride',
	segments: [
		[
			{ lat: 51, lng: 4, alt: 12, time: null },
			{ lat: 51.0001, lng: 4.0002, alt: null, time: 1000 }
		]
	]
});

it('saves encoded and reads back a decoded route with its gaps', async () => {
	const store = memoryStore();
	const repo = routeRepository(store);
	expect(await repo.save(route())).toEqual({ ok: true, value: undefined });
	expect((await store.list())[0]).toMatchObject({
		id: 'route',
		segments: [{ poly: expect.any(String) }]
	});
	const twoGaps: Route = {
		...route(),
		segments: route().segments.concat([[route().segments[0][0]]])
	};
	await repo.save(twoGaps);
	expect(await repo.list()).toEqual([twoGaps]);
	expect(await repo.get('route')).toEqual(twoGaps);
	expect(await repo.get('absent')).toBeUndefined();
});

it('upgrades legacy path rows on read', async () => {
	const legacy: LegacyRouteRow = { id: 'old', path: [{ lat: 51, lng: 4 }] };
	const repo = routeRepository(memoryStore([legacy]));
	expect(await repo.list()).toEqual([
		{
			id: 'old',
			name: null,
			sport: 'ride',
			segments: [[{ lat: 51, lng: 4, alt: null, time: null }]]
		}
	]);
});

it('skips a corrupt encoded row and reports failed writes', async () => {
	const corrupt = { ...encodeRoute(route()), segments: [{ poly: '!!!' }] };
	const repo = routeRepository(memoryStore([corrupt]));
	expect(await repo.list()).toEqual([]);
	const failing = routeRepository({
		...memoryStore(),
		putAll: async () => {
			throw new Error('locked');
		}
	});
	expect(await failing.save(route())).toEqual(err('Cannot save route: Error: locked'));
});

it('lists every route, however many there are', async () => {
	const repo = routeRepository(memoryStore());
	const ids = ['a', 'b', 'c', 'd', 'e'];
	for (const id of ids) await repo.save({ ...route(), id });
	expect((await repo.list()).map(({ id }) => id)).toEqual(ids);
});

it('forgets a route, and says when the device refuses', async () => {
	const store = memoryStore();
	const repo = routeRepository(store);
	await repo.save(route());
	expect(await repo.remove('route')).toEqual({ ok: true, value: undefined });
	expect(await repo.list()).toEqual([]);
	const broken = routeRepository({ ...store, remove: () => Promise.reject(new Error('locked')) });
	expect(await broken.remove('route')).toEqual(err('Cannot remove route: Error: locked'));
});
