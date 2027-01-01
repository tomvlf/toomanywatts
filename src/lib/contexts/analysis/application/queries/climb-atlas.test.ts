// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import type { Track, TrackStartReader } from '$lib/contexts/outdoor/domain/ports';
import { memoryTrackRepository } from '$lib/contexts/outdoor/domain/memory';
import { err, ok } from '$lib/shared-kernel/types';
import { type StoredNamedClimbAttempt } from '../../domain/ports';
import {
	memoryAthleteClimbRepository,
	memoryClimbRepository,
	memoryClimbWishRepository,
	memoryNamedClimbAttemptRepository
} from '../../domain/memory';
import { shapeClimb } from '../../domain/terrain/atlas';
import { memoryClimbAtlas } from '../../domain/terrain/memory';
import type { StoredClimb } from '../../domain/terrain/rows';
import { getClimbAtlas, getClimbGround, getClimbHeights, getClimbTimes } from './climb-atlas';

const paterberg = shapeClimb({
	id: 'osm:paterberg',
	name: 'Paterberg',
	side: null,
	aliases: [],
	category: null,
	lengthM: 400,
	gainM: 45,
	gainSampled: false,
	maxGrade: 20,
	heights: null,
	road: [
		{ lat: 50.78, lng: 3.6 },
		{ lat: 50.784, lng: 3.6 }
	]
});
const pass = (id: string, trackId: string, more = {}): StoredNamedClimbAttempt => ({
	id,
	trackId,
	namedClimbId: 'osm:paterberg',
	name: 'Paterberg',
	aliases: [],
	variant: null,
	country: 'BE',
	licence: 'ODbL-1.0',
	startIdx: 0,
	endIdx: 50,
	distanceM: 400,
	riseM: 45,
	elapsedMs: 90_000,
	coverage: 1,
	...more
});
const hill: StoredClimb = {
	id: 'c1',
	trackId: 't1',
	startIdx: 0,
	endIdx: 4,
	startM: 0,
	endM: 500,
	lengthM: 500,
	gain: 30,
	loss: 0,
	avgGrade: 6,
	steepest100: null,
	steepest500: null,
	steepest1000: null,
	fiets: 0.18,
	category: null,
	polyline: [
		[45, 6],
		[45.004, 6]
	] as unknown as StoredClimb['polyline']
};
const starts: TrackStartReader = {
	starts: async () =>
		ok(
			new Map([
				['t1', 1000],
				['t2', 3000],
				['t3', 2000]
			])
		)
} as TrackStartReader;
const dependencies = (more = {}) => ({
	atlas: memoryClimbAtlas(ok([paterberg])),
	climbs: memoryClimbRepository(),
	namedAttempts: memoryNamedClimbAttemptRepository([
		pass('a', 't1'),
		pass('b', 't2', { elapsedMs: 60_000, joinedM: 100 }),
		pass('c', 't3', { elapsedMs: 80_000 })
	]),
	athleteClimbs: memoryAthleteClimbRepository(),
	trackStarts: starts,
	wishes: memoryClimbWishRepository(),
	recordings: { summaries: async () => [{ id: 'activity-2', trackId: 't2' }] as never },
	...more
});

describe('the climbs page reads one list', () => {
	it('puts the rides on the catalog climb; a late join counts but is no best time', async () => {
		const read = await getClimbAtlas(dependencies())();
		expect(read).toMatchObject({
			ok: true,
			value: {
				climbs: [{ id: 'osm:paterberg', rides: 3, bestMs: 80_000, lastMs: 3000 }],
				areas: [{ id: 'flanders', climbs: 1, rides: 3 }],
				catalogError: null
			}
		});
	});

	it('marks a catalog climb on the athlete’s list, not one the catalog no longer has', async () => {
		const wishes = memoryClimbWishRepository([
			{ id: 'osm:paterberg', savedAt: 1 },
			{ id: 'osm:gone', savedAt: 2 }
		]);
		const namedAttempts = memoryNamedClimbAttemptRepository();
		const wished = async (more = {}) => {
			const read = await getClimbAtlas(dependencies({ namedAttempts, ...more }))();
			return read.ok && read.value.climbs.map(({ id, wished }) => [id, wished]);
		};
		expect(await wished()).toEqual([['osm:paterberg', false]]);
		expect(await wished({ wishes })).toEqual([['osm:paterberg', true]]);
	});

	it('still lists the athlete’s own climbs without the catalog, and says why', async () => {
		const read = await getClimbAtlas(
			dependencies({
				atlas: memoryClimbAtlas(err('offline')),
				climbs: memoryClimbRepository([hill]),
				namedAttempts: memoryNamedClimbAttemptRepository()
			})
		)();
		expect(read).toMatchObject({
			ok: true,
			value: {
				climbs: [{ name: null, own: true, rides: 1, climbId: 'c1', lastMs: 1000 }],
				catalogError: 'offline'
			}
		});
	});

	it('gives every time newest first, with its activity', async () => {
		const read = await getClimbTimes(dependencies())('osm:paterberg');
		expect(read.ok && read.value).toEqual([
			{ id: 'b', activityId: 'activity-2', dateMs: 3000, ms: 60_000, late: true },
			{ id: 'c', activityId: null, dateMs: 2000, ms: 80_000, late: false },
			{ id: 'a', activityId: null, dateMs: 1000, ms: 90_000, late: false }
		]);
		expect(await getClimbTimes(dependencies())('osm:other')).toEqual(ok([]));
	});

	it('gives the times up a hill of the athlete’s own, one without a clock too', async () => {
		const again = { ...hill, id: 'c2', trackId: 't2', groupId: 'c1', elapsedMs: 70_000 };
		const climbs = memoryClimbRepository([{ ...hill, groupId: 'c1' }, again]);
		expect(await getClimbTimes(dependencies({ climbs }))('group:c1')).toEqual(
			ok([
				{ id: 'c2', activityId: 'activity-2', dateMs: 3000, ms: 70_000, late: false },
				{ id: 'c1', activityId: null, dateMs: 1000, ms: null, late: false }
			])
		);
	});

	it('reports what it cannot read instead of an empty list', async () => {
		const blocked = async () => {
			throw Error('blocked');
		};
		const trackStarts = { starts: async () => err('no dates') };
		const recordings = { summaries: blocked };
		expect(await getClimbAtlas(dependencies({ trackStarts }))()).toEqual(err('no dates'));
		expect(await getClimbTimes(dependencies({ trackStarts }))('osm:paterberg')).toEqual(
			err('no dates')
		);
		expect((await getClimbTimes(dependencies({ recordings }))('osm:paterberg')).ok).toBe(false);
		const climbs = { ...memoryClimbRepository(), get: blocked, outlines: blocked, list: blocked };
		expect((await getClimbAtlas(dependencies({ climbs }))()).ok).toBe(false);
		const tracks = memoryTrackRepository();
		expect((await getClimbHeights({ climbs, tracks })('c1')).ok).toBe(false);
		expect(await getClimbHeights({ climbs: memoryClimbRepository(), tracks })('c1')).toEqual(
			ok(null)
		);
	});

	it('gives the land as the catalog has it', async () => {
		expect(await getClimbGround(memoryClimbAtlas(ok([])))()).toEqual(
			await memoryClimbAtlas(ok([])).ground()
		);
	});
});

describe('heights measured on a ride', () => {
	const track = (elevations: (number | null)[]): Track =>
		({
			id: 't1',
			sport: 'ride',
			startedAt: 0,
			status: 'saved',
			segments: [
				{
					points: elevations.map((elevation, i) => ({
						lat: 45 + i * 0.001,
						lng: 6,
						at: i * 1000,
						elevation,
						accuracy: 5,
						speedMps: 5,
						paused: false,
						grade: null
					}))
				}
			]
		}) as Track;
	const heights = async (elevations: (number | null)[]) => {
		const tracks = memoryTrackRepository();
		await tracks.save(track(elevations));
		return getClimbHeights({ climbs: memoryClimbRepository([hill]), tracks })('c1');
	};

	it('spreads them evenly over the climb, in decimetres', async () => {
		const read = await heights([100, 110, 120, 130, 140]);
		if (!read.ok || !read.value) throw Error('no heights');
		expect(read.value).toHaveLength(61);
		expect([read.value[0], read.value[30], read.value[60]]).toEqual([1000, 1200, 1400]);
	});

	it('is unknown without altitude at an end or over a long stretch, never filled in', async () => {
		expect(await heights([null, 110, 120, 130, 140])).toEqual(ok(null));
		expect(await heights([100, 110, 120, 130, null])).toEqual(ok(null));
		expect(await heights([100, null, null, 130, 140])).toEqual(ok(null));
	});
});
