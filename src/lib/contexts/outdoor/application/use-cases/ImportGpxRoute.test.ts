// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import { err, ok } from '$lib/shared-kernel/types';
import { EventBus } from '$lib/shared-kernel/events';
import { type RouteImporter } from '../../domain/ports';
import { memoryRouteRepository } from '../../domain/memory';
import type { RouteDraft } from '../../domain/model';
import { ImportGpxRoute } from './ImportGpxRoute';

const draft = (overrides: Partial<RouteDraft> = {}): RouteDraft => ({
	name: 'Canal loop',
	sport: 'ride',
	segments: [[{ lat: 51, lng: 4, alt: 12, time: null }]],
	...overrides
});

const importer = (draft: RouteDraft | Error): RouteImporter => ({
	import: async () => (draft instanceof Error ? err(draft.message) : ok(draft))
});

function harness(draft: RouteDraft | Error) {
	const routes = memoryRouteRepository();
	const bus = new EventBus();
	const events: string[] = [];
	bus.on('RouteImported', ({ id }) => events.push(id));
	const run = ImportGpxRoute({ importer: importer(draft), routes, bus });
	return { routes, events, run };
}

it('imports one parsed route with its segments and publishes the event', async () => {
	const { routes, events, run } = harness(
		draft({
			segments: [
				[{ lat: 51, lng: 4, alt: null, time: null }],
				[{ lat: 52, lng: 5, alt: 1, time: 2 }]
			]
		})
	);
	const result = await run({ id: 'route', source: { xml: '<gpx/>' } });
	expect(result.ok && result.value).toEqual({
		id: 'route',
		name: 'Canal loop',
		sport: 'ride',
		segments: [[{ lat: 51, lng: 4, alt: null, time: null }], [{ lat: 52, lng: 5, alt: 1, time: 2 }]]
	});
	expect(await routes.list()).toHaveLength(1);
	expect(events).toEqual(['route']);
});

it('prefers the athlete sport and name over the file metadata', async () => {
	const { run } = harness(draft({ sport: 'run', name: 'File name' }));
	const result = await run({
		id: 'route',
		source: { xml: '<gpx/>' },
		sport: 'ride',
		name: 'My name'
	});
	expect(result.ok && result.value.sport).toBe('ride');
	expect(result.ok && result.value.name).toBe('My name');
	const unnamed = await run({ id: 'other', source: { xml: '<gpx/>' }, name: null });
	expect(unnamed.ok && unnamed.value.sport).toBe('run');
	expect(unnamed.ok && unnamed.value.name).toBeNull();
});

it('defaults a file without a sport to ride, like every legacy record', async () => {
	const { run } = harness(draft({ sport: null }));
	const result = await run({ id: 'route', source: { zip: new Uint8Array() } });
	expect(result.ok && result.value.sport).toBe('ride');
});

it('rejects corrupt imports and empty paths without storing anything', async () => {
	const { routes, events, run } = harness(new Error('Invalid GPX document.'));
	expect(await run({ id: 'route', source: { xml: 'corrupt' } })).toEqual(
		err('Invalid GPX document.')
	);
	const {
		routes: emptyRoutes,
		events: emptyEvents,
		run: emptyRun
	} = harness(draft({ segments: [] }));
	expect((await emptyRun({ id: 'r', source: { xml: '<gpx/>' } })).ok).toBe(false);
	expect(await routes.list()).toHaveLength(0);
	expect(await emptyRoutes.list()).toHaveLength(0);
	expect(events).toEqual([]);
	expect(emptyEvents).toEqual([]);
});
