// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import {
	getClimb,
	getClimbAttempts,
	getClimbOverview,
	getClimbs,
	getRideClimbs,
	readClimbs
} from './climbs';
import { readSegmentHistory, readSegments } from './segments';
import { exportClimbsCsv } from './export-climbs-csv';
import {
	memoryAthleteClimbRepository,
	memoryClimbRepository,
	memoryNamedClimbAttemptRepository,
	memorySegmentRepository,
	type AthleteNamedClimb,
	type StoredNamedClimbAttempt
} from '../../domain/ports';
import type { StoredClimb } from '../../domain/terrain/rows';
import {
	memoryTrackCensus,
	memoryTrackRepository,
	type Track,
	type TrackCensusReader
} from '$lib/contexts/outdoor/domain/ports';
import { err, ok } from '$lib/shared-kernel/types';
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
	expect(row!.startsWith('a,Climb 1,track-1,0,50,0,500,500,30,0,6,8.5,200,300,,,,,,,0.18,')).toBe(
		true
	);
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
		['a2', 5]
	]);
	const summary = await query();
	// One entry per group: the two ascents of hill 'a' collapse into their representative.
	expect(summary.ok && summary.value).toHaveLength(2);
	const hillA = summary.ok ? summary.value.find((row) => row.groupId === 'a') : undefined;
	expect(hillA?.id).toBe('a2');
	expect(hillA?.timesClimbed).toBe(2);
	expect(hillA?.bestTimeMs).toBe(300_000);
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
	// Two groups collapse to two entries, each counted by its own ascents.
	expect(result.ok && result.value).toHaveLength(2);
	const counts = new Map(
		result.ok ? result.value.map((row) => [row.groupId, row.timesClimbed]) : []
	);
	expect(counts.get('h1-1')).toBe(3);
	expect(counts.get('h2-0')).toBe(70);
});

it('counts a faint ascent only on a hill another ride measured in full', async () => {
	const rows: StoredClimb[] = [
		{ ...climb('full', 't1'), groupId: 'hill', elapsedMs: 200_000 },
		{ ...climb('faint', 't2'), groupId: 'hill', faint: true, lengthM: 490, elapsedMs: 180_000 },
		{ ...climb('bump', 't3'), groupId: 'bump', faint: true, elapsedMs: 100_000 }
	];
	const climbs = memoryClimbRepository(rows);
	const listed = await getClimbs({ climbs })();
	expect(listed).toMatchObject({
		ok: true,
		value: [{ id: 'full', groupId: 'hill', timesClimbed: 2, bestTimeMs: 180_000 }]
	});
	expect(listed.ok && listed.value).toHaveLength(1);
	const read = await readClimbs(climbs)();
	expect(read.ok && read.value.map(({ id }) => id)).toEqual(['full', 'faint']);
});

it('takes no best time from an ascent joined partway up', async () => {
	const climbs = memoryClimbRepository([
		{ ...climb('a', 't1'), groupId: 'hill', lengthM: 1_000, elapsedMs: 300_000 },
		{ ...climb('b', 't2'), groupId: 'hill', lengthM: 1_010, elapsedMs: 290_000 },
		{ ...climb('c', 't3'), groupId: 'hill', lengthM: 600, elapsedMs: 150_000 }
	]);
	expect(await getClimbs({ climbs })()).toMatchObject({
		ok: true,
		value: [{ id: 'a', timesClimbed: 3, bestTimeMs: 290_000 }]
	});
});

it('returns climb detail context and the overview rows', async () => {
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
	const overview = await getClimbOverview({ climbs, census: memoryTrackCensus() })();
	expect(overview.ok && overview.value.climbs).toHaveLength(1);
});

/** A census that fails the test when read: climbs alone must answer the page. */
const unreadCensus: TrackCensusReader = {
	census: async () => {
		throw new Error('read the tracks although climbs exist');
	}
};

describe('climb overview', () => {
	it('answers table, map and empty state from the climbs without reading tracks', async () => {
		const rows = [
			{ ...climb('short', 'track-1'), lengthM: 400 },
			{ ...climb('long', 'track-1'), startIdx: 60, endIdx: 90, lengthM: 2_000 },
			{ ...climb('mid', 'track-2'), lengthM: 900 }
		];
		const overview = await getClimbOverview({
			climbs: memoryClimbRepository(rows),
			census: unreadCensus
		})({ minDistanceM: 500 });
		expect(overview).toEqual(
			ok(
				expect.objectContaining({
					total: 3,
					totalGainM: 60,
					tracks: 'measured'
				})
			)
		);
		if (!overview.ok) return;
		// The table and the map show the same filtered rows, longest first.
		expect(overview.value.climbs.map((row) => row.id)).toEqual(['long', 'mid']);
		expect(overview.value.climbs.find((row) => row.id === 'long')?.name).toBe('Climb 2');
	});

	it('returns every filtered climb, without a cap', async () => {
		const rows = Array.from({ length: 250 }, (_, index) => climb(`c${index}`, 'track-1'));
		const overview = await getClimbOverview({
			climbs: memoryClimbRepository(rows),
			census: unreadCensus
		})();
		expect(overview.ok && overview.value.climbs).toHaveLength(250);
		expect(overview.ok && overview.value.totalGainM).toBe(250 * 30);
		expect(overview.ok && 'map' in overview.value).toBe(false);
	});

	it.each([
		['none', [] as Track[]],
		['unmeasured', [{ ...trackFixture('flat'), segments: [] }]],
		['measured', [trackFixture('hilly')]]
	] as const)('takes the tracks census only without climbs: %s', async (expected, tracks) => {
		const overview = await getClimbOverview({
			climbs: memoryClimbRepository(),
			census: memoryTrackCensus(tracks)
		})();
		expect(overview).toEqual(ok({ climbs: [], total: 0, totalGainM: 0, tracks: expected }));
	});

	it('reports a failed census instead of claiming no tracks', async () => {
		const overview = await getClimbOverview({
			climbs: memoryClimbRepository(),
			census: { census: async () => err('Cannot read the saved tracks: blocked') }
		})();
		expect(overview).toEqual(err('Cannot read the saved tracks: blocked'));
	});
});

describe('climb group collapse', () => {
	const ascent = (
		id: string,
		trackId: string,
		groupId: string,
		lengthM: number,
		gain: number,
		elapsedMs: number | null
	): StoredClimb => ({ ...climb(id, trackId), groupId, lengthM, gain, elapsedMs });

	it('lists one entry per group with the group aggregates and the representative stats', async () => {
		// The reported situation: three rides up the same hill, correctly grouped.
		const rows = [
			ascent('t1:0-50', 't1', 'g1', 800, 63, 180_000),
			ascent('t2:0-50', 't2', 'g1', 800, 59, 200_000),
			ascent('t3:0-50', 't3', 'g1', 700, 60, null)
		];
		const result = await getClimbs({ climbs: memoryClimbRepository(rows) })();
		expect(result.ok && result.value).toHaveLength(1);
		const entry = result.ok ? result.value[0] : undefined;
		// Median length 800 m; the tie between t1 and t2 breaks by ID.
		expect(entry?.id).toBe('t1:0-50');
		expect(entry?.groupId).toBe('g1');
		expect(entry?.distanceM).toBe(800);
		expect(entry?.gainM).toBe(63);
		expect(entry?.timesClimbed).toBe(3);
		expect(entry?.bestTimeMs).toBe(180_000);
	});

	it('picks the same representative whatever order the rows are stored in', async () => {
		const rows = [
			ascent('t1:0-50', 't1', 'g1', 800, 63, 180_000),
			ascent('t2:0-50', 't2', 'g1', 800, 59, 200_000),
			ascent('t3:0-50', 't3', 'g1', 700, 60, null)
		];
		const forward = await getClimbs({ climbs: memoryClimbRepository(rows) })();
		const backward = await getClimbs({ climbs: memoryClimbRepository([...rows].reverse()) })();
		expect(forward.ok && forward.value[0]?.id).toBe('t1:0-50');
		expect(backward.ok && backward.value[0]?.id).toBe('t1:0-50');
	});

	it('counts groups in total and sums every listed ascent gain in totalGainM', async () => {
		const rows = [
			ascent('t1:0-50', 't1', 'g1', 800, 63, 180_000),
			ascent('t2:0-50', 't2', 'g1', 700, 59, null),
			ascent('t3:0-50', 't3', 'g2', 1200, 120, 300_000)
		];
		const overview = await getClimbOverview({
			climbs: memoryClimbRepository(rows),
			census: unreadCensus
		})();
		expect(overview).toEqual(ok(expect.objectContaining({ total: 2, totalGainM: 63 + 59 + 120 })));
		// The distance filter drops group g1 (representative 700 m), not just one ascent.
		const filtered = await getClimbOverview({
			climbs: memoryClimbRepository(rows),
			census: unreadCensus
		})({ minDistanceM: 1000 });
		expect(filtered).toEqual(ok(expect.objectContaining({ total: 2, totalGainM: 120 })));
		if (!filtered.ok) return;
		expect(filtered.value.climbs.map((row) => row.groupId)).toEqual(['g2']);
	});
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
	expect(attempt?.activityId).toBe('recording-1');
	expect(attempt?.durationMs).toBe(60_000);
	expect(attempt?.avgPowerW).toBe(250);
	expect(attempt?.maxPowerW).toBe(300);
	expect(attempt?.avgSpeedMps).toBe(7);
	expect(attempt?.avgHrBpm).toBe(155);
	expect(attempt?.vamMPerHour).toBe(1200);
	expect(attempt && 'profile' in attempt).toBe(false);
});

it('leaves an attempt without a saved track or dated recording undated, listed last', async () => {
	const climbs = memoryClimbRepository([
		{ ...climb('climb-gone', 'track-gone'), groupId: 'g' },
		{ ...climb('climb-a', 'track-1'), groupId: 'g' }
	]);
	const recordings = new MemoryRecordingRepository([]);
	const attempts = await getClimbAttempts({
		climbs,
		tracks: memoryTrackRepository([trackFixture('track-1')]),
		recordings,
		samples: memoryRecordingSamples(recordings)
	})('climb-a');
	expect(attempts.ok && attempts.value.map((a) => [a.id, a.dateMs, a.activityId])).toEqual([
		['climb-a', trackFixture('track-1').startedAt, null],
		['climb-gone', null, null]
	]);
});

describe('athlete-named climbs', () => {
	const grouped = (id: string, trackId: string, groupId: string): StoredClimb => ({
		...climb(id, trackId),
		groupId
	});
	const rows = [
		grouped('t1:0-50', 't1', 'g'),
		grouped('t2:0-50', 't2', 'g'),
		grouped('t3:0-50', 't3', 'other')
	];
	const own: AthleteNamedClimb = {
		id: 'athlete:g',
		name: 'Kerkhofstraat',
		groupId: 'g',
		sourceClimbId: 't1:0-50',
		checkpoints: [],
		lengthM: 500,
		namedAt: 1
	};
	const attempt = (
		trackId: string,
		namedClimbId: string,
		name: string
	): StoredNamedClimbAttempt => ({
		id: `${trackId}:${namedClimbId}:0-50`,
		trackId,
		namedClimbId,
		name,
		aliases: [],
		variant: null,
		country: '',
		licence: null,
		startIdx: 0,
		endIdx: 50,
		distanceM: 500,
		riseM: null,
		elapsedMs: null,
		coverage: 1
	});

	it('shows the group name on its single overview entry, and finds it by search', async () => {
		const list = getClimbs({
			climbs: memoryClimbRepository(rows),
			athleteClimbs: memoryAthleteClimbRepository([own])
		});
		const all = await list({}, { key: 'name', direction: 'asc' });
		if (!all.ok) throw new Error(all.error);
		expect(
			all.value.map(({ id, name, nameSource, named }) => ({ id, name, nameSource, named }))
		).toEqual([
			{ id: 't3:0-50', name: 'Climb 1', nameSource: 'auto', named: false },
			{ id: 't1:0-50', name: 'Kerkhofstraat', nameSource: 'athlete', named: true }
		]);
		expect(all.value[0]).not.toHaveProperty('aliases');
		const found = await list({ search: 'kerkhof' });
		expect(found.ok && found.value.map(({ id }) => id)).toEqual(['t1:0-50']);
	});

	it('names the group entry from a catalog pass on any of its ascents', async () => {
		// The representative ascent has no catalog pass; its sibling in the group does.
		const list = getClimbs({
			climbs: memoryClimbRepository([grouped('t1:0-50', 't1', 'g'), grouped('t2:0-50', 't2', 'g')]),
			namedAttempts: memoryNamedClimbAttemptRepository([
				attempt('t2', 'osm:berendries', 'Berendries')
			])
		});
		const result = await list();
		expect(result.ok && result.value).toHaveLength(1);
		const entry = result.ok ? result.value[0] : undefined;
		// Equal lengths: the lower ID represents the group, but the catalog name wins.
		expect(entry?.id).toBe('t1:0-50');
		expect(entry?.groupId).toBe('g');
		expect(entry?.name).toBe('Berendries');
		expect(entry?.nameSource).toBe('catalog');
		expect(entry?.named).toBe(true);
	});

	it('names a climb by the pass closest to it in extent, not the first one', async () => {
		const upper = { ...attempt('t1', 'osm:muur', 'Muur'), variant: 'Upper', startIdx: 36 };
		const whole = { ...attempt('t1', 'osm:muur:full', 'Muur'), variant: 'Full ascent' };
		const deps = {
			climbs: memoryClimbRepository([grouped('t1:0-50', 't1', 'g')]),
			namedAttempts: memoryNamedClimbAttemptRepository([upper, whole])
		};
		expect(await getClimbs(deps)()).toMatchObject({
			ok: true,
			value: [{ name: 'Muur', namedVariant: 'Full ascent' }]
		});
	});

	it('shows one name on the overview and on the page of the ascent it links to', async () => {
		const deps = {
			climbs: memoryClimbRepository([grouped('t1:0-50', 't1', 'g'), grouped('t2:0-50', 't2', 'g')]),
			tracks: memoryTrackRepository([]),
			namedAttempts: memoryNamedClimbAttemptRepository([attempt('t2', 'osm:roch', 'Saint-Roch')])
		};
		expect(await getClimbs(deps)()).toMatchObject({
			ok: true,
			value: [{ id: 't1:0-50', name: 'Saint-Roch' }]
		});
		expect(await getClimb(deps)('t1:0-50')).toMatchObject({
			ok: true,
			value: { name: 'Saint-Roch', nameSource: 'catalog' }
		});
	});

	it('lets a catalog pass win, and uses the current name of an athlete-named pass', async () => {
		const detail = getClimb({
			climbs: memoryClimbRepository(rows),
			tracks: memoryTrackRepository([]),
			namedAttempts: memoryNamedClimbAttemptRepository([
				attempt('t1', 'osm:muur', 'Muur van Geraardsbergen'),
				attempt('t3', 'athlete:g', 'Stale name')
			]),
			athleteClimbs: memoryAthleteClimbRepository([own])
		});
		expect(await detail('t1:0-50')).toMatchObject({
			ok: true,
			value: { name: 'Muur van Geraardsbergen', nameSource: 'catalog' }
		});
		expect(await detail('t3:0-50')).toMatchObject({
			ok: true,
			value: { name: 'Kerkhofstraat', nameSource: 'athlete' }
		});
	});

	it('ignores a pass over a name the athlete removed', async () => {
		const detail = getClimb({
			climbs: memoryClimbRepository(rows),
			tracks: memoryTrackRepository([]),
			namedAttempts: memoryNamedClimbAttemptRepository([attempt('t3', 'athlete:g', 'Removed')]),
			athleteClimbs: memoryAthleteClimbRepository([])
		});
		expect(await detail('t3:0-50')).toMatchObject({
			ok: true,
			value: { name: 'Climb 1', nameSource: 'auto' }
		});
	});
});

describe('getRideClimbs', () => {
	const ascent = (id: string, trackId: string, extra: Partial<StoredClimb> = {}): StoredClimb => ({
		...climb(id, trackId),
		groupId: 'hill',
		elapsedMs: 600_000,
		...extra
	});
	const starts = (dates: Record<string, number>) => ({
		starts: async () => ok(new Map(Object.entries(dates)))
	});

	it('lists the climbs in ride order beside the last ascent on an earlier ride', async () => {
		const rows = [
			ascent('second', 'today', { groupId: 'other', startIdx: 90, endIdx: 120 }),
			ascent('first', 'today', { elapsedMs: 580_000 }),
			ascent('again', 'today', { startIdx: 60, endIdx: 80 }),
			ascent('old', 'spring', { elapsedMs: 640_000 }),
			ascent('recent', 'autumn', { elapsedMs: 612_000 }),
			ascent('untimed', 'winter', { elapsedMs: null }),
			ascent('later', 'tomorrow'),
			ascent('undated', 'unknown')
		];
		const read = getRideClimbs({
			climbs: memoryClimbRepository(rows),
			trackStarts: starts({ spring: 100, autumn: 200, winter: 250, today: 300, tomorrow: 400 })
		});
		const found = await read('today');
		if (!found.ok) throw Error(found.error);
		expect(found.value.map(({ id, name }) => [id, name])).toEqual([
			['first', 'Climb 1'],
			['again', 'Climb 2'],
			['second', 'Climb 3']
		]);
		// An untimed, later or undated ride is never the comparison, nor is this ride itself.
		expect(found.value[0]).toMatchObject({
			durationMs: 580_000,
			previous: { durationMs: 612_000, dateMs: 200 }
		});
		expect(found.value[2].previous).toBeNull();
	});

	it('compares nothing when this ride has no known start, and lists none without climbs', async () => {
		const climbs = memoryClimbRepository([ascent('a', 'today'), ascent('b', 'spring')]);
		const undated = await getRideClimbs({ climbs, trackStarts: starts({ spring: 1 }) })('today');
		expect(undated.ok && undated.value[0].previous).toBeNull();
		expect(await getRideClimbs({ climbs, trackStarts: starts({}) })('nowhere')).toEqual({
			ok: true,
			value: []
		});
	});

	it('reports unreadable start times instead of dropping the comparison', async () => {
		const climbs = memoryClimbRepository([ascent('a', 'today')]);
		const read = getRideClimbs({ climbs, trackStarts: { starts: async () => err('closed') } });
		expect(await read('today')).toEqual({ ok: false, error: 'closed' });
	});
});

it('reads one climb and one ride without every stored climb, faint ones included', async () => {
	const repository = memoryClimbRepository([
		{ ...climb('full', 'old'), groupId: 'hill', elapsedMs: 200_000 },
		// Two rides over the hill were measured faintly; the bump never was in full.
		{ ...climb('faint', 'today'), groupId: 'hill', faint: true, elapsedMs: 180_000 },
		{ ...climb('bump', 'today'), groupId: 'bump', faint: true, startIdx: 60, endIdx: 80 },
		{ ...climb('next', 'today'), groupId: 'next', startIdx: 90, endIdx: 120 }
	]);
	const climbs = {
		...repository,
		list: async () => {
			throw Error('read every climb');
		}
	};
	const ride = await getRideClimbs({
		climbs,
		trackStarts: { starts: async () => ok(new Map([['old', 1] as const, ['today', 2] as const])) }
	})('today');
	if (!ride.ok) throw Error(ride.error);
	// The bump is neither listed nor counted in the made-up names.
	expect(ride.value.map(({ id, name }) => [id, name])).toEqual([
		['faint', 'Climb 1'],
		['next', 'Climb 2']
	]);
	expect(ride.value[0].previous).toMatchObject({ durationMs: 200_000 });
	const detail = await getClimb({ climbs, tracks: memoryTrackRepository([]) })('faint');
	expect(detail).toMatchObject({ ok: true, value: { timesClimbed: 2, bestTimeMs: 180_000 } });
	const attempts = await getClimbAttempts({
		climbs,
		tracks: memoryTrackRepository([]),
		recordings: new MemoryRecordingRepository([]),
		samples: memoryRecordingSamples(new MemoryRecordingRepository([]))
	})('faint');
	expect(attempts.ok && attempts.value).toHaveLength(2);
});
