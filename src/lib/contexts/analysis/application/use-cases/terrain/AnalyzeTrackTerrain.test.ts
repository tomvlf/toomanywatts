// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import { AnalyzeTrackTerrain, type TerrainCompute } from './AnalyzeTrackTerrain';
import { analyzeTrackTerrain } from '../../../domain/terrain/analyze';
import {
	memoryClimbRepository,
	memorySegmentRepository,
	type SegmentRepository
} from '../../../domain/ports';
import { trackAlongLatitude, rampElevation } from '../../../domain/terrain/__fixtures__/tracks';
import type { Track } from '$lib/contexts/outdoor/domain/ports';
import type { StoredSegment } from '../../../domain/terrain/rows';

/**
 * The production compute path is the pure domain function in a worker that holds the
 * stored segments; tests run it inline against the repository's current segments.
 */
const computeWith =
	(segments: SegmentRepository): TerrainCompute =>
	async (request) =>
		analyzeTrackTerrain(
			request.points,
			(await segments.list()).map(({ id, points }) => ({ id, points }))
		);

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
	it('stores the detected climbs and registers long enough spans as new segments', async () => {
		const track = trackOf(steadyClimbPoints(), 'track-1');
		const climbs = memoryClimbRepository();
		const segments = memorySegmentRepository();
		const analyze = AnalyzeTrackTerrain({
			readTrack: async () => track,
			climbs,
			segments,
			compute: computeWith(segments)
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
		const stored = segments.rows();
		expect(stored).toHaveLength(1);
		// The one 5600 m span registers once, with its ride ledger entry and measured time.
		expect(stored[0].lengthM).toBeGreaterThan(5000);
		expect(stored[0].rides).toEqual([
			{ trackId: 'track-1', startedAt: 1_000, elapsedMs: expect.any(Number) }
		]);
	});

	it('recognizes a repeated ride, counts it once and never double-counts a re-analysis', async () => {
		const climbs = memoryClimbRepository();
		const segments = memorySegmentRepository();
		const tracks = new Map([
			['track-1', trackOf(steadyClimbPoints(), 'track-1', 1_000)],
			['track-2', trackOf(steadyClimbPoints(), 'track-2', 86_400_000)]
		]);
		const analyze = AnalyzeTrackTerrain({
			readTrack: async (id) => tracks.get(id),
			climbs,
			segments,
			compute: computeWith(segments)
		});
		await analyze('track-1');
		await analyze('track-2');
		const afterTwo = segments.rows();
		expect(afterTwo).toHaveLength(1);
		expect(afterTwo[0].rides).toHaveLength(2);
		const first = climbs.rows().find((row) => row.trackId === 'track-1');
		const repeatedClimb = climbs.rows().find((row) => row.trackId === 'track-2');
		expect(first?.groupId).toBe(first?.id);
		expect(repeatedClimb?.groupId).toBe(first?.id);
		expect(repeatedClimb?.elapsedMs).toBeGreaterThan(0);
		// Re-analyzing an already counted track changes nothing.
		await analyze('track-1');
		expect(segments.rows()[0].rides).toHaveLength(2);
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
		const segments = memorySegmentRepository();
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
			segments,
			compute: computeWith(segments)
		});
		await analyze('one-hill');
		await analyze('two-hills');
		// The second ride covered the first one's whole route.
		expect(segments.rows()[0].rides).toHaveLength(2);
		const [shared] = climbs.rows().filter((row) => row.trackId === 'one-hill');
		const later = climbs
			.rows()
			.filter((row) => row.trackId === 'two-hills')
			.sort((a, b) => a.startIdx - b.startIdx);
		expect(later).toHaveLength(2);
		expect(later[0].groupId).toBe(shared.id);
		expect(later[1].groupId).toBe(later[1].id);
	});

	it('sends only nearby stored climbs to grouping and stores nothing when it fails', async () => {
		const climbs = memoryClimbRepository();
		const segments = memorySegmentRepository();
		const tracks = new Map([
			['track-1', trackOf(steadyClimbPoints(), 'track-1', 1_000)],
			['track-2', trackOf(steadyClimbPoints(), 'track-2', 86_400_000)]
		]);
		await AnalyzeTrackTerrain({
			readTrack: async (id) => tracks.get(id),
			climbs,
			segments,
			compute: computeWith(segments)
		})('track-1');
		const stored = climbs.rows()[0];
		// A climb far away on another ride is never offered for matching.
		const far = {
			...stored,
			id: 'far:0-1',
			trackId: 'far',
			polyline: stored.polyline.map((p) => ({ lat: p.lat + 1, lng: p.lng }))
		};
		await climbs.replaceForTrack('far', [far]);
		const offered: string[][] = [];
		const result = await AnalyzeTrackTerrain({
			readTrack: async (id) => tracks.get(id),
			climbs,
			segments,
			compute: computeWith(segments),
			group: async ({ stored: candidates }) => {
				offered.push(candidates.map(({ id }) => id));
				return { ok: false, error: 'The terrain worker failed.' };
			}
		})('track-2');
		expect(offered).toEqual([[stored.id]]);
		expect(result).toEqual({ ok: false, error: 'The terrain worker failed.' });
		expect(
			climbs
				.rows()
				.map((row) => row.trackId)
				.sort()
		).toEqual(['far', 'track-1']);
	});

	it('records no effort when the ridden span is much longer than the matched segment', async () => {
		const short = trackOf(
			trackAlongLatitude({ spacingM: 10, count: 101, elevation: () => 0 }),
			'short'
		);
		const climbs = memoryClimbRepository();
		const segments = memorySegmentRepository();
		let tracks = new Map([['short', short]]);
		const analyze = AnalyzeTrackTerrain({
			readTrack: async (id) => tracks.get(id),
			climbs,
			segments,
			compute: computeWith(segments)
		});
		await analyze('short');
		const known = segments.rows();
		expect(known).toHaveLength(1);
		expect(known[0].lengthM).toBeGreaterThan(900);
		// A three-kilometre ride that covers the same kilometre registers, but is no effort.
		tracks = new Map([
			[
				'long',
				trackOf(trackAlongLatitude({ spacingM: 10, count: 301, elevation: () => 0 }), 'long')
			]
		]);
		await analyze('long');
		const covered: StoredSegment | undefined = segments
			.rows()
			.find((row) => row.id === known[0].id);
		expect(covered?.rides).toHaveLength(2);
		expect(covered?.rides[1]).toMatchObject({ trackId: 'long', elapsedMs: null });
	});

	it('skips spans shorter than the segment floor', async () => {
		const climbs = memoryClimbRepository();
		const segments = memorySegmentRepository();
		const analyze = AnalyzeTrackTerrain({
			readTrack: async () =>
				trackOf(trackAlongLatitude({ spacingM: 10, count: 21, elevation: () => 0 }), 'tiny'),
			climbs,
			segments,
			compute: computeWith(segments)
		});
		expect(await analyze('tiny')).toEqual({ ok: true, value: undefined });
		expect(segments.rows()).toEqual([]);
	});

	it('reports missing tracks and worker failures without touching storage', async () => {
		const climbs = memoryClimbRepository();
		const segments = memorySegmentRepository();
		const missing = AnalyzeTrackTerrain({
			readTrack: async () => undefined,
			climbs,
			segments,
			compute: computeWith(segments)
		});
		expect(await missing('nope')).toEqual({ ok: false, error: 'No saved track with this ID.' });
		const failing = AnalyzeTrackTerrain({
			readTrack: async () => trackOf(steadyClimbPoints(), 'track-1'),
			climbs,
			segments,
			compute: async () => ({ ok: false, error: 'The terrain worker failed.' })
		});
		expect(await failing('track-1')).toEqual({ ok: false, error: 'The terrain worker failed.' });
		expect(climbs.rows()).toEqual([]);
		expect(segments.rows()).toEqual([]);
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
		const segments = memorySegmentRepository();
		const analyze = AnalyzeTrackTerrain({
			readTrack: async () => twoSegments,
			climbs,
			segments,
			compute: computeWith(segments)
		});
		expect(await analyze('split')).toEqual({ ok: true, value: undefined });
		// Two spans, the short one below the floor: one segment row, one climb row.
		expect(segments.rows()).toHaveLength(1);
		const row = climbs.rows()[0];
		expect(row).toBeTruthy();
		// The stored polyline stays inside the climb's own indexes of the flattened stream.
		const flat = twoSegments.segments.flatMap((segment, i) =>
			i ? [null, ...segment.points] : [...segment.points]
		);
		expect(row.endIdx).toBeLessThan(flat.length);
	});
});
