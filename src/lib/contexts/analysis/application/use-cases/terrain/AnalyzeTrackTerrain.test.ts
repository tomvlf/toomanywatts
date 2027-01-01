// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import { AnalyzeTrackTerrain, flattenTrack, type TerrainCompute } from './AnalyzeTrackTerrain';
import { analyzeTrackTerrain } from '../../../domain/terrain/analyze';
import { type ClimbRepository } from '../../../domain/ports';
import { memoryClimbRepository } from '../../../domain/memory';
import { createClimbIndex } from '../../../domain/terrain/climbGroups';
import { trackAlongLatitude, rampElevation } from '../../../domain/terrain/__fixtures__/tracks';
import type { Track } from '$lib/contexts/outdoor/domain/ports';

/**
 * The production compute path is the pure domain function in a worker that holds the
 * stored climbs; tests run it inline against the repository's current climbs.
 */
const computeWith =
	(climbs: ClimbRepository): TerrainCompute =>
	async (request) => {
		const index = createClimbIndex();
		for (const climb of await climbs.list()) index.add(climb);
		return analyzeTrackTerrain(request.points, index, request.trackId);
	};

/** Turn synthetic terrain points into a saved outdoor track with one fix per second. */
const trackOf = (
	points: ReturnType<typeof trackAlongLatitude>,
	id: string,
	startedAt = 1_000
): Track => ({
	id,
	sport: 'ride',
	startedAt,
	status: 'saved',
	segments: [
		{
			points: points.map((point, index) => ({
				lat: point.lat,
				lng: point.lng,
				at: startedAt + index * 1000,
				elevation: point.elevation ?? null,
				accuracy: null,
				speedMps: null,
				grade: null,
				paused: false
			}))
		}
	]
});

const steadyClimbPoints = () =>
	trackAlongLatitude({
		spacingM: 10,
		count: 561,
		elevation: rampElevation({ leadInM: 300, climbM: 5000, gradePercent: 6, startElevation: 100 })
	});

describe('AnalyzeTrackTerrain', () => {
	it('flattens a day-long 1 Hz segment too long to spread into call arguments', () => {
		const point = {
			lat: 50,
			lng: 4,
			at: 0,
			elevation: null,
			accuracy: null,
			speedMps: null,
			grade: null,
			paused: false
		};
		const long: Track = {
			id: 'ultra',
			sport: 'ride',
			startedAt: 0,
			status: 'saved',
			segments: [{ points: Array.from({ length: 200_000 }, () => point) }, { points: [point] }]
		};
		const flat = flattenTrack(long);
		expect(flat).toHaveLength(200_002);
		expect(flat[200_000]).toBeNull();
	});

	it('stores the detected climbs with a capped path', async () => {
		const track = trackOf(steadyClimbPoints(), 'track-1');
		const climbs = memoryClimbRepository();
		const analyze = AnalyzeTrackTerrain({
			readTrack: async () => track,
			climbs,
			compute: computeWith(climbs)
		});
		expect(await analyze('track-1')).toEqual({ ok: true, value: undefined });
		const rows = climbs.rows();
		expect(rows).toHaveLength(1);
		expect(rows[0]).toMatchObject({
			trackId: 'track-1',
			gain: expect.any(Number),
			category: 'Cat 3'
		});
		expect(rows[0].polyline.length).toBeLessThanOrEqual(256);
	});

	it('groups a repeated climb with the first and keeps the groups on a re-analysis', async () => {
		const climbs = memoryClimbRepository();
		const tracks = new Map([
			['track-1', trackOf(steadyClimbPoints(), 'track-1', 1_000)],
			['track-2', trackOf(steadyClimbPoints(), 'track-2', 86_400_000)]
		]);
		const analyze = AnalyzeTrackTerrain({
			readTrack: async (id) => tracks.get(id),
			climbs,
			compute: computeWith(climbs)
		});
		await analyze('track-1');
		await analyze('track-2');
		const first = climbs.rows().find((row) => row.trackId === 'track-1');
		const repeatedClimb = climbs.rows().find((row) => row.trackId === 'track-2');
		expect(first?.groupId).toBe(first?.id);
		expect(repeatedClimb?.groupId).toBe(first?.id);
		expect(repeatedClimb?.elapsedMs).toBeGreaterThan(0);
		// Re-analyzing an earlier track changes nothing.
		await analyze('track-1');
		expect(climbs.rows().map((row) => row.groupId)).toEqual([first?.id, first?.id]);
	});

	it('groups climbs by their own path, not by the ridden route they lie on', async () => {
		// Regression: a later ride over a known route linked every one of its climbs to that
		// route, so a hill only climbed once showed the route's ride count.
		const hill = (fromM: number) => (d: number) =>
			d < fromM ? 0 : d < fromM + 1_000 ? (d - fromM) * 0.06 : 60;
		// Down again between the hills, so detection keeps them apart.
		const descent = (d: number) => (d < 2_000 ? 0 : d < 3_000 ? (d - 2_000) * 0.06 : 60);
		const twoHills = (d: number) => hill(500)(d) - descent(d) + hill(4_000)(d);
		const climbs = memoryClimbRepository();
		const tracks = new Map([
			[
				'one-hill',
				trackOf(
					trackAlongLatitude({ spacingM: 10, count: 601, elevation: hill(500) }),
					'one-hill',
					1_000
				)
			],
			[
				'two-hills',
				trackOf(
					trackAlongLatitude({ spacingM: 10, count: 601, elevation: twoHills }),
					'two-hills',
					86_400_000
				)
			]
		]);
		const analyze = AnalyzeTrackTerrain({
			readTrack: async (id) => tracks.get(id),
			climbs,
			compute: computeWith(climbs)
		});
		await analyze('one-hill');
		await analyze('two-hills');
		const [shared] = climbs.rows().filter((row) => row.trackId === 'one-hill');
		const later = climbs
			.rows()
			.filter((row) => row.trackId === 'two-hills')
			.sort((a, b) => a.startIdx - b.startIdx);
		expect(later).toHaveLength(2);
		expect(later[0].groupId).toBe(shared.id);
		expect(later[1].groupId).toBe(later[1].id);
	});

	it('reports missing tracks and worker failures without touching storage', async () => {
		const climbs = memoryClimbRepository();
		const missing = AnalyzeTrackTerrain({
			readTrack: async () => undefined,
			climbs,
			compute: computeWith(climbs)
		});
		expect(await missing('nope')).toEqual({ ok: false, error: 'No saved track with this ID.' });
		const failing = AnalyzeTrackTerrain({
			readTrack: async () => trackOf(steadyClimbPoints(), 'track-1'),
			climbs,
			compute: async () => ({ ok: false, error: 'The terrain worker failed.' })
		});
		expect(await failing('track-1')).toEqual({ ok: false, error: 'The terrain worker failed.' });
		expect(climbs.rows()).toEqual([]);
	});

	it('keeps the flattened indexes aligned with nulls between track segments', async () => {
		const points = steadyClimbPoints();
		const twoSegments: Track = {
			id: 'split',
			sport: 'ride',
			startedAt: 0,
			status: 'saved',
			segments: [
				{
					points: points.slice(0, 10).map((point, index) => ({
						lat: point.lat,
						lng: point.lng,
						at: index * 1000,
						elevation: point.elevation ?? null,
						accuracy: null,
						speedMps: null,
						grade: null,
						paused: false
					}))
				},
				{
					points: points.slice(10, 561).map((point, index) => ({
						lat: point.lat,
						lng: point.lng,
						at: (index + 1) * 1000,
						elevation: point.elevation ?? null,
						accuracy: null,
						speedMps: null,
						grade: null,
						paused: false
					}))
				}
			]
		};
		const climbs = memoryClimbRepository();
		const analyze = AnalyzeTrackTerrain({
			readTrack: async () => twoSegments,
			climbs,
			compute: computeWith(climbs)
		});
		expect(await analyze('split')).toEqual({ ok: true, value: undefined });
		expect(climbs.rows()).toHaveLength(1);
		const row = climbs.rows()[0];
		expect(row).toBeTruthy();
		// The stored polyline stays inside the climb's own indexes of the flattened stream.
		const flat = twoSegments.segments.flatMap((segment, i) =>
			i ? [null, ...segment.points] : [...segment.points]
		);
		expect(row.endIdx).toBeLessThan(flat.length);
	});
});
