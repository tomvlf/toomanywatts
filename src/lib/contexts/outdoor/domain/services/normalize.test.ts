// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import type { Track, TrackPoint, Route } from '../model';
import { normalizeRouteRow, normalizeTrackRow } from './normalize';

const point = (second: number): TrackPoint => ({
	at: second * 1000,
	lat: 51.1,
	lng: 3.7,
	accuracy: 5,
	elevation: 10,
	speedMps: 4,
	paused: false,
	grade: null
});

it('normalizes a legacy flat track into saved segments with a defaulted sport', () => {
	const track = normalizeTrackRow({
		id: 'old',
		points: [point(0), point(1), null, { lat: 51.2, lng: 3.8 }]
	});
	expect(track).toEqual({
		id: 'old',
		sport: 'ride',
		startedAt: 0,
		status: 'saved',
		segments: [{ points: [point(0), point(1)] }, { points: [{ lat: 51.2, lng: 3.8 }] }]
	});
});

it('keeps current track rows and only defaults their sport spelling', () => {
	const current: Track = {
		id: 'new',
		sport: 'Ride',
		startedAt: 1000,
		status: 'recording',
		segments: [{ points: [point(1)] }]
	};
	expect(normalizeTrackRow(current)).toEqual({ ...current, sport: 'ride' });
});

it('normalizes a legacy route path into one nameless segment', () => {
	const route = normalizeRouteRow({ id: 'old', path: [{ lat: 1, lng: 2 }] });
	expect(route).toEqual({
		id: 'old',
		name: null,
		sport: 'ride',
		segments: [[{ lat: 1, lng: 2, alt: null, time: null }]]
	});
});

it('keeps current route rows untouched', () => {
	const current: Route = {
		id: 'new',
		name: 'Loop',
		sport: 'run',
		segments: [[{ lat: 1, lng: 2, alt: 3, time: null }]]
	};
	expect(normalizeRouteRow(current)).toEqual(current);
});

it('reports an empty path honestly instead of inventing a segment', () => {
	expect(normalizeRouteRow({ id: 'empty', path: [] }).segments).toEqual([]);
});

it('reports an unknown start time as epoch zero', () => {
	const track = normalizeTrackRow({ id: 'coords', points: [{ lat: 1, lng: 2 }] });
	expect(track.startedAt).toBe(0);
});
