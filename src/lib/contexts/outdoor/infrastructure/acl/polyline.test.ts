// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import { err } from '$lib/shared-kernel/types';
import type {
	Track,
	TrackPoint,
	TrackRow,
	Route,
	LegacyTrackRow,
	LegacyRouteRow
} from '../../domain/model';
import { decodePolyline } from '$lib/formats/polyline';
import { encodeRoute, encodeTrack, upgradeRouteRow, upgradeTrackRow } from './polyline';

const point = (second: number, overrides: Partial<TrackPoint> = {}): TrackPoint => ({
	at: second * 1000,
	lat: 51 + second / 1e4,
	lng: 4 + second / 1e4,
	accuracy: 5,
	elevation: 10 + second,
	speedMps: 5,
	paused: false,
	grade: 0.01,
	...overrides
});

const track = (overrides: Partial<Track> = {}): Track => ({
	id: 'track',
	sport: 'ride',
	startedAt: 0,
	status: 'recording',
	segments: [{ points: [point(0), point(1, { split: true }), point(2, { paused: true })] }],
	...overrides
});

it('round-trips a track through the encoded row', () => {
	const row = encodeTrack(track());
	expect(row.segments[0].split).toEqual([1]);
	const decoded = upgradeTrackRow(row);
	expect(decoded.ok && decoded.value).toEqual(track());
});

it('omits sidecar arrays that carry no measurement at all', () => {
	const bare = track({
		segments: [
			{
				points: [
					{
						at: 0,
						lat: 1,
						lng: 2,
						elevation: null,
						accuracy: null,
						speedMps: null,
						paused: false,
						grade: null
					},
					{
						at: 1000,
						lat: 1,
						lng: 2,
						elevation: null,
						accuracy: null,
						speedMps: null,
						paused: false,
						grade: null
					}
				]
			}
		]
	});
	const row = encodeTrack(bare);
	expect(row.segments[0].elevation).toBeUndefined();
	expect(row.segments[0].speed).toBeUndefined();
	expect(row.segments[0].accuracy).toBeUndefined();
	expect(row.segments[0].grade).toBeUndefined();
	expect(row.segments[0].split).toBeUndefined();
	const bare2 = upgradeTrackRow(row);
	expect(bare2.ok && bare2.value?.segments[0].points[0].elevation).toBeNull();
});

it('encodes legacy plain-coordinate points without inventing measurements', () => {
	const legacy = track({
		segments: [{ points: [point(0), { lat: 51.1, lng: 4.1 } as unknown as TrackPoint] }]
	});
	const row = encodeTrack(legacy);
	const decoded = upgradeTrackRow(row);
	// The stored row keeps the coordinate; its unknown fields read back as the honest defaults.
	expect(decoded.ok && decoded.value.segments[0].points[1].lat).toBe(51.1);
	expect(decoded.ok && decoded.value.segments[0].points[1].elevation).toBeNull();
});

it('upgrades decoded rows from every earlier generation', () => {
	const decoded: Track = { ...track(), status: 'saved' };
	const current = upgradeTrackRow(decoded);
	expect(current.ok && current.value).toEqual(decoded);
	const legacy: LegacyTrackRow = { id: 'old', points: [point(0), null, point(1)] };
	const upgraded = upgradeTrackRow(legacy);
	expect(upgraded.ok && upgraded.value.segments).toHaveLength(2);
	expect(upgraded.ok && upgraded.value.sport).toBe('ride');
});

it('reports a corrupt encoded row instead of inventing points', () => {
	const row: TrackRow = {
		...encodeTrack(track()),
		segments: [{ poly: '!!!', at: [0], paused: [0] }]
	};
	expect(upgradeTrackRow(row)).toMatchObject({ ok: false });
});

const route = (): Route => ({
	id: 'route',
	name: 'Loop',
	sport: 'run',
	segments: [
		[
			{ lat: 51, lng: 4, alt: 10, time: 1000 },
			{ lat: 51.1, lng: 4.1, alt: null, time: null }
		]
	]
});

it('round-trips a route through the encoded row', () => {
	const row = encodeRoute(route());
	const decoded = upgradeRouteRow(row);
	expect(decoded.ok && decoded.value).toEqual(route());
});

it('omits all-null route sidecars and upgrades legacy path rows', () => {
	const bare: Route = {
		id: 'r',
		name: null,
		sport: 'ride',
		segments: [[{ lat: 1, lng: 2, alt: null, time: null }]]
	};
	const row = encodeRoute(bare);
	expect(row.segments[0].alt).toBeUndefined();
	expect(row.segments[0].time).toBeUndefined();
	const legacy: LegacyRouteRow = { id: 'old', path: [{ lat: 1, lng: 2 }] };
	const upgraded = upgradeRouteRow(legacy);
	expect(upgraded.ok && upgraded.value.segments).toEqual([
		[{ lat: 1, lng: 2, alt: null, time: null }]
	]);
});

it('decodes the stored coordinates through the shared codec', () => {
	const row = encodeTrack(track());
	const poly = row.segments[0].poly;
	const coordinates = decodePolyline(poly);
	expect(coordinates.ok && coordinates.value).toHaveLength(3);
});
