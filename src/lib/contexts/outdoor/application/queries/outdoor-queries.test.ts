// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import { memoryRouteRepository } from '../../domain/ports';
import type { Route } from '../../domain/model';
import { ListRoutes, GetRoute } from './routes';
import { readTrackTotals } from './track-totals';
import { displayPath, DISPLAY_POINT_BUDGET } from './display-path';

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

it('sums measured totals per segment without bridging gaps', () => {
	const point = (second: number, paused = false) => ({
		at: second * 1000,
		lat: 51,
		lng: 4 + second / 10000,
		elevation: 100 + second,
		accuracy: 5,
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
	expect(totals.elevationGain).toBeCloseTo(2, 5);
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
