// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import { memoryRouteRepository } from '../../domain/memory';
import type { Route } from '../../domain/model';
import { ListRoutes, ListRouteSummaries, GetRoute, GetRouteProfile } from './routes';
import { readTrackTotals } from './track-totals';
import {
	displayPath,
	liveDisplayPath,
	DISPLAY_POINT_BUDGET,
	LIVE_PATH_REFRESH
} from './display-path';

const route: Route = {
	id: 'route',
	name: 'Loop',
	sport: 'ride',
	segments: [[{ lat: 51, lng: 4, alt: null, time: null }]]
};

it('lists and looks up stored routes', async () => {
	const routes = memoryRouteRepository([route]);
	expect(await ListRoutes(routes)()).toEqual([route]);
	expect(await GetRoute(routes)('route')).toEqual(route);
	expect(await GetRoute(routes)('absent')).toBeUndefined();
});

it('reports a missing route and a route without elevation instead of a flat profile', async () => {
	const routes = memoryRouteRepository([route]);
	expect(await GetRouteProfile(routes)('absent')).toEqual({
		ok: false,
		error: 'This route is no longer stored.'
	});
	expect(await GetRouteProfile(routes)('route')).toEqual({
		ok: false,
		error: 'This route has no elevation to ride.'
	});
});

it('sums measured totals per segment without bridging gaps', () => {
	const point = (second: number, paused = false) => ({
		at: second * 1000,
		lat: 51,
		lng: 4 + second / 10000,
		elevation: 100 + 2 * second,
		accuracy: null,
		speedMps: 5,
		paused,
		grade: null
	});
	const totals = readTrackTotals({
		id: 't',
		sport: 'ride',
		startedAt: 0,
		status: 'saved',
		segments: [{ points: [point(0), point(1)] }, { points: [point(5), point(6)] }]
	});
	expect(totals.segments).toHaveLength(2);
	// The four-second gap between segments adds no moving time or distance.
	expect(totals.movingTime).toBe(2000);
	expect(totals.distance).toBeGreaterThan(10);
	expect(totals.elevationGain).toBeCloseTo(4, 5);
});

it('keeps short rendered paths unchanged and downsamples long ones for display', () => {
	const short = Array.from({ length: 10 }, (_, i) => ({ lat: i, lng: i }));
	expect(displayPath(short)).toEqual(short);
	const long = Array.from({ length: 5000 }, (_, i) => ({ lat: 51 + i / 1e5, lng: 4 }));
	const rendered = displayPath(long);
	expect(rendered.length).toBeLessThanOrEqual(DISPLAY_POINT_BUDGET);
	// The first and last measured points always survive the display downsample.
	expect(rendered[0]).toEqual(long[0]);
	expect(rendered.at(-1)).toEqual(long.at(-1));
	// A degenerate budget returns the honest full path rather than a broken one.
	expect(displayPath(short, 0)).toEqual(short);
});

it('keeps a growing live path within budget without reading the whole track every second', () => {
	const at = (index: number) => ({ lat: 50 + Math.sin(index / 50), lng: 4 + index / 1000 });
	const track = Array.from({ length: 5000 }, (_, index) => at(index));
	const live = liveDisplayPath();
	const first = live(track);
	expect(first.length).toBeLessThanOrEqual(DISPLAY_POINT_BUDGET);
	// Between full passes the newest points are appended; the line ends at the newest fix.
	const reads: number[] = [];
	const watched = new Proxy(track, {
		get(target, key, receiver) {
			if (typeof key === 'string' && /^\d+$/.test(key)) reads.push(Number(key));
			return Reflect.get(target, key, receiver);
		}
	});
	for (let second = 0; second < LIVE_PATH_REFRESH - 1; second++) {
		track.push(at(track.length));
		const path = live(watched);
		expect(path.at(-1)).toEqual(track.at(-1));
		expect(path.length).toBeLessThan(DISPLAY_POINT_BUDGET + LIVE_PATH_REFRESH);
	}
	expect(reads.every((index) => index >= 5000)).toBe(true);
	// The next point triggers a full pass again, back within budget.
	track.push(at(track.length));
	expect(live(track).length).toBeLessThanOrEqual(DISPLAY_POINT_BUDGET);
	// A new, shorter ride starts over.
	expect(live(track.slice(0, 3))).toEqual(track.slice(0, 3));
});

it('lists routes by name with the unnamed last, and passes a failed read on', async () => {
	const named = (id: string, name: string | null) => ({ ...route, id, name });
	const routes = memoryRouteRepository([named('1', null), named('2', 'b'), named('3', 'A')]);
	const listed = await ListRouteSummaries(routes)();
	expect(listed.ok && listed.value.map(({ id }) => id)).toEqual(['3', '2', '1']);
	const broken = { ...routes, list: () => Promise.reject(new Error('locked')) };
	expect(await ListRouteSummaries(broken)()).toEqual({
		ok: false,
		error: 'Cannot read your routes: Error: locked'
	});
});

it('answers in words when storage fails', async () => {
	const broken = { ...memoryRouteRepository([]), get: () => Promise.reject(new Error('closed')) };
	expect(await GetRouteProfile(broken)('r1')).toEqual({
		ok: false,
		error: 'Cannot read the route: closed'
	});
});
