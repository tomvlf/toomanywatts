// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import { EventBus } from '$lib/shared-kernel/events';
import { memoryRouteRepository, memoryTrackRepository } from '../../domain/memory';
import type { Track } from '../../domain/model';
import { PlanRoute } from './PlanRoute';

const track = (segments: Track['segments']): Track => ({
	id: 'track',
	sport: 'run',
	startedAt: 0,
	status: 'saved',
	segments
});

const point = (second: number) => ({
	at: second * 1000,
	lat: 51 + second / 1e4,
	lng: 4,
	elevation: 10 + second,
	accuracy: 5,
	speedMps: 3,
	paused: false,
	grade: null
});

function harness(stored: Track[] = []) {
	const tracks = memoryTrackRepository(stored);
	const routes = memoryRouteRepository();
	const bus = new EventBus();
	const events: string[] = [];
	bus.on('RouteImported', ({ id }) => events.push(id));
	return { run: PlanRoute({ tracks, routes, bus }), routes, events };
}

it('plans a route from a recorded track, keeping its gaps', async () => {
	const { run, routes, events } = harness([
		track([{ points: [point(0), point(1)] }, { points: [{ ...point(2), elevation: null }] }])
	]);
	const result = await run({ id: 'route', trackId: 'track', name: 'Home loop' });
	expect(result.ok && result.value).toEqual({
		id: 'route',
		name: 'Home loop',
		sport: 'run',
		segments: [
			[
				{ lat: 51, lng: 4, alt: 10, time: 0 },
				{ lat: 51.0001, lng: 4, alt: 11, time: 1000 }
			],
			[{ lat: 51.0002, lng: 4, alt: null, time: 2000 }]
		]
	});
	expect(await routes.list()).toHaveLength(1);
	expect(events).toEqual(['route']);
});

it('refuses unknown tracks and point-less tracks without inventing a path', async () => {
	const { run } = harness([track([]), track([{ points: [] }])]);
	expect((await run({ id: 'r', trackId: 'absent' })).ok).toBe(false);
	const empty = await run({ id: 'r', trackId: 'track' });
	if (empty.ok) throw Error('An empty track must not plan a route');
	expect((await run({ id: 'r2', trackId: 'track', name: 'x' })).ok).toBe(false);
});

it('answers in words when storage fails', async () => {
	const tracks = { ...memoryTrackRepository([]), get: () => Promise.reject(new Error('closed')) };
	const plan = PlanRoute({ tracks, routes: memoryRouteRepository(), bus: new EventBus() });
	expect(await plan({ id: 'route', trackId: 'track', name: 'Loop' })).toEqual({
		ok: false,
		error: 'Cannot make a route: closed'
	});
});
