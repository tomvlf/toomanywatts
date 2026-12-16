// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import { getClimb, getClimbAttempts, getClimbMapPoints, getClimbs, readClimbs } from './climbs';
import { readSegmentHistory, readSegments } from './segments';
import { exportClimbsCsv } from './export-climbs-csv';
import { memoryClimbRepository, memorySegmentRepository } from '../../domain/ports';
import type { StoredClimb } from '../../domain/terrain/rows';
import { memoryTrackRepository, type Track } from '$lib/contexts/outdoor/domain/ports';
import { MemoryRecordingRepository, memoryRecordingSamples } from '../../domain/memory';

const climb = (id: string, trackId: string): StoredClimb => ({
	id,
	trackId,
	startIdx: 0,
	endIdx: 50,
	startM: 0,
	endM: 500,
	lengthM: 500,
	gain: 30,
	loss: 0,
	avgGrade: 6,
	steepest100: { lengthM: 100, grade: 8.5, startM: 200, endM: 300 },
	steepest500: null,
	steepest1000: null,
	fiets: 0.18,
	category: null,
	polyline: []
});

it('reads stored climbs, narrowed to one track when asked', async () => {
	const repo = memoryClimbRepository([climb('a', 'track-1'), climb('b', 'track-2')]);
	const read = readClimbs(repo);
	expect(await read()).toMatchObject({ ok: true, value: [{ id: 'a' }, { id: 'b' }] });
	expect(await read({ trackId: 'track-2' })).toMatchObject({ ok: true, value: [{ id: 'b' }] });
});

it('summarizes segments by ridden count and keeps only the fastest efforts', async () => {
	const repo = memorySegmentRepository([
		{
			id: 'seg-1',
			points: [{ lat: 0, lng: 0 }],
			lengthM: 1000,
			rides: [
				{ trackId: 't1', startedAt: 30, elapsedMs: 900 },
				{ trackId: 't2', startedAt: 20, elapsedMs: 500 },
				{ trackId: 't3', startedAt: 10, elapsedMs: 700 },
				{ trackId: 't4', startedAt: 40, elapsedMs: null }
			]
		},
		{ id: 'seg-2', points: [], lengthM: 500, rides: [] }
	]);
	const summaries = await readSegments(repo)();
	expect(summaries.ok && summaries.value.map((s) => [s.id, s.timesRidden])).toEqual([
		['seg-1', 4],
		['seg-2', 0]
	]);
	const seg1 = summaries.ok ? summaries.value[0] : undefined;
	// The three fastest timed rides lead; the untimed ride never becomes a best effort.
	expect(seg1?.bestEfforts.map((ride) => ride.trackId)).toEqual(['t2', 't3', 't1']);
	const history = await readSegmentHistory(repo)('seg-1');
	expect(history.ok && history.value.rides).toHaveLength(4);
	expect(await readSegmentHistory(repo)('seg-none')).toEqual({
		ok: false,
		error: 'No segment with this ID.'
	});
});

it('exports climbs as CSV text with a header row and empty cells for missing windows', async () => {
	const repo = memoryClimbRepository([climb('a', 'track-1')]);
	const exported = await exportClimbsCsv(repo)();
	expect(exported.ok).toBe(true);
	const csv = exported.ok ? exported.value : '';
	const [header, row] = csv.split('\r\n');
	expect(header).toContain('trackId,');
	expect(header).toContain('name,');
	expect(header).toContain('steepest100GradePercent');
	expect(row!.startsWith('a,Climb 1,track-1,0,50,0,500,500,30,0,6,8.5,200,300,,,,,,,0.18,')).toBe(true);
	// No climbs at all still yields an honest header-only file.
	const empty = await exportClimbsCsv(memoryClimbRepository())();
	expect(empty.ok && empty.value.split('\r\n')).toHaveLength(1);
});

const trackFixture = (id: string, startedAt = 1_000): Track => ({
	id,
	sport: 'ride',
	startedAt,
	status: 'saved',
	segments: [
		{
			points: [
				{
					lat: 51,
					lng: 4,
					at: startedAt,
					elevation: 100,
					accuracy: 5,
					speedMps: 8,
					paused: false,
					grade: 2
				},
				{
					lat: 51.001,
					lng: 4.001,
					at: startedAt + 1_000,
					elevation: 110,
					accuracy: 5,
					speedMps: 7,
					paused: false,
					grade: 10
				},
				{
					lat: 51.002,
					lng: 4.002,
					at: startedAt + 2_000,
					elevation: 120,
					accuracy: 5,
					speedMps: 6,
					paused: false,
					grade: 10
				}
			]
		}
	]
});

it('filters, sorts and summarizes climbs with recurring and untimed null states', async () => {
	const rows = [
		{
			...climb('a', 'track-1'),
			groupId: 'a',
			elapsedMs: 300_000,
			lengthM: 800,
			gain: 40,
			avgGrade: 5,
			category: 'Cat 4' as const,
			polyline: [{ lat: 51, lng: 4 }]
		},
		{
			...climb('b', 'track-1'),
			lengthM: 1200,
			gain: 120,
			avgGrade: 10,
			category: 'Cat 2' as const,
			polyline: [{ lat: 52, lng: 5 }]
		},
		// The same hill as 'a' on another ride, without a measured time.
		{
			...climb('a2', 'track-2'),
			groupId: 'a',
			elapsedMs: null,
			avgGrade: 5,
			polyline: [{ lat: 51, lng: 4 }]
		}
	];
	const climbs = memoryClimbRepository(rows);
	const tracks = memoryTrackRepository([trackFixture('track-1'), trackFixture('track-2')]);
	const query = getClimbs({ climbs, tracks });
	const filtered = await query({ search: 'climb', category: 'Cat 2', minDistanceM: 1000 });
	expect(filtered.ok && filtered.value.map((row) => row.id)).toEqual(['b']);
	const sorted = await query({}, { key: 'avgGrade', direction: 'desc' });
	expect(sorted.ok && sorted.value.map((row) => [row.id, row.avgGrade])).toEqual([
		['b', 10],
		['a', 5],
		['a2', 5]
	]);
	const summary = await query();
	expect(summary.ok && summary.value.find((row) => row.id === 'a')?.timesClimbed).toBe(2);
	expect(summary.ok && summary.value.find((row) => row.id === 'a')?.bestTimeMs).toBe(300_000);
	expect(summary.ok && summary.value.find((row) => row.id === 'a2')?.timesClimbed).toBe(2);
	expect(summary.ok && summary.value.find((row) => row.id === 'b')?.timesClimbed).toBe(1);
	expect(summary.ok && summary.value.find((row) => row.id === 'b')?.bestTimeMs).toBeNull();
});

it('counts each climb by its own ascents, not by how often its route was ridden', async () => {
	// Regression: every climb on a often-ridden route showed that route's ride count.
	// Here 70 rides pass the same road, but only three of them went up hill 'h1'.
	const rows: StoredClimb[] = [
		...[1, 2, 3].map((n) => ({ ...climb(`h1-${n}`, `ride-${n}`), groupId: 'h1-1' })),
		...Array.from({ length: 70 }, (_, n) => ({
			...climb(`h2-${n}`, `ride-${n}`),
			startIdx: 100,
			groupId: 'h2-0'
		}))
	];
	const result = await getClimbs({ climbs: memoryClimbRepository(rows) })();
	const counts = new Map(result.ok ? result.value.map((row) => [row.id, row.timesClimbed]) : []);
	expect(counts.get('h1-1')).toBe(3);
	expect(counts.get('h2-5')).toBe(70);
});

it('returns climb detail context and capped overview map points', async () => {
	const row: StoredClimb = {
		...climb('climb-a', 'track-1'),
		// The fixture track has three fixes: the climb spans all of them.
		startIdx: 0,
		endIdx: 2,
		groupId: 'climb-a',
		elapsedMs: 250_000,
		polyline: [
			{ lat: 51, lng: 4 },
			{ lat: 51.002, lng: 4.002 }
		]
	};
	const climbs = memoryClimbRepository([row]);
	const tracks = memoryTrackRepository([trackFixture('track-1')]);
	const detail = await getClimb({ climbs, tracks })('climb-a');
	expect(detail.ok).toBe(true);
	expect(detail.ok && detail.value?.name).toBe('Climb 1');
	expect(detail.ok && detail.value?.timesClimbed).toBe(1);
	expect(detail.ok && detail.value?.bestTimeMs).toBe(250_000);
	expect(detail.ok && detail.value?.profile?.runs).toHaveLength(1);
	expect(detail.ok && detail.value?.profile?.bands.length).toBeGreaterThan(0);
	expect(detail.ok && detail.value && 'surroundingTracks' in detail.value).toBe(false);
	const map = await getClimbMapPoints({ climbs, maxPoints: 1 })();
	expect(map.ok && map.value.points).toHaveLength(1);
	expect(map.ok && map.value.capped).toBe(false);
});

it('reads many stored climbs without geometry matching or scanning segment points', async () => {
	const rows = Array.from({ length: 500 }, (_, index) =>
		climb(`climb-${index}`, `track-${index % 10}`)
	);
	const repo = memoryClimbRepository(rows);
	const query = getClimbs({ climbs: repo, tracks: memoryTrackRepository() });
	const result = await query();
	expect(result.ok).toBe(true);
	expect(result.ok && result.value).toHaveLength(500);
	expect(result.ok && result.value[0]?.timesClimbed).toBe(1);
});

it('aggregates attempt power, speed, HR and VAM while preserving null measurements', async () => {
	const row: StoredClimb = {
		...climb('climb-a', 'track-1'),
		elapsedMs: 60_000,
		startIdx: 0,
		endIdx: 2,
		lengthM: 500,
		gain: 20,
		polyline: [
			{ lat: 51, lng: 4 },
			{ lat: 51.002, lng: 4.002 }
		]
	};
	const climbs = memoryClimbRepository([row]);
	const tracks = memoryTrackRepository([trackFixture('track-1')]);
	const recordings = new MemoryRecordingRepository([
		{
			id: 'recording-1',
			trackId: 'track-1',
			recordedAt: 1_000,
			durationMinutes: 1,
			samples: [
				{ at: 1_000, power: 200, speedMps: 8, hr: 150, grade: 10, cadence: 90 },
				{ at: 2_000, power: null, speedMps: null, hr: null, grade: 10, cadence: null },
				{ at: 3_000, power: 300, speedMps: 6, hr: 160, grade: 10, cadence: 90 }
			]
		}
	]);
	const attempts = await getClimbAttempts({
		climbs,
		tracks,
		recordings,
		samples: memoryRecordingSamples(recordings)
	})('climb-a');
	expect(attempts.ok).toBe(true);
	const attempt = attempts.ok ? attempts.value[0] : undefined;
	expect(attempt?.durationMs).toBe(60_000);
	expect(attempt?.avgPowerW).toBe(250);
	expect(attempt?.maxPowerW).toBe(300);
	expect(attempt?.avgSpeedMps).toBe(7);
	expect(attempt?.avgHrBpm).toBe(155);
	expect(attempt?.vamMPerHour).toBe(1200);
	expect(attempt && 'profile' in attempt).toBe(false);
});
