// SPDX-License-Identifier: Apache-2.0
import { deleteDB } from 'idb';
import { afterEach, expect, it } from 'vitest';
import type { StoredClimb, StoredNamedClimbAttempt } from '../../../analysis/domain/ports';
import { climbRepository, namedClimbAttemptRepository, segmentRepository } from './terrain.idb';

afterEach(async () => deleteDB('tmw'));

const climb = (id: string, trackId: string): StoredClimb => ({
	id,
	trackId,
	startIdx: 0,
	endIdx: 10,
	startM: 0,
	endM: 100,
	lengthM: 100,
	gain: 6,
	loss: 0,
	avgGrade: 6,
	steepest100: null,
	steepest500: null,
	steepest1000: null,
	fiets: 0.36,
	category: null,
	polyline: []
});

it('replaces only the named track climbs through the per-track index', async () => {
	const climbs = climbRepository();
	expect(
		await climbs.replaceForTrack('track-1', [climb('a', 'track-1'), climb('b', 'track-1')])
	).toEqual({
		ok: true,
		value: undefined
	});
	expect(await climbs.replaceForTrack('track-2', [climb('c', 'track-2')])).toEqual({
		ok: true,
		value: undefined
	});
	expect(await climbs.replaceForTrack('track-1', [climb('d', 'track-1')])).toEqual({
		ok: true,
		value: undefined
	});
	expect((await climbs.list()).map((row) => row.id).sort()).toEqual(['c', 'd']);
	expect(await climbs.get('c')).toMatchObject({ trackId: 'track-2' });
});

it('merges only the stored groups connected by a bridging climb', async () => {
	const climbs = climbRepository();
	await climbs.replaceForTrack('track-1', [{ ...climb('a', 'track-1'), groupId: 'group-a' }]);
	await climbs.replaceForTrack('track-2', [{ ...climb('b', 'track-2'), groupId: 'group-b' }]);
	await climbs.replaceForTrack('track-3', [climb('legacy', 'track-3')]);

	expect(
		await climbs.replaceForTrack(
			'bridge',
			[{ ...climb('bridge:0-10', 'bridge'), groupId: 'group-a' }],
			[
				{ from: 'group-b', to: 'group-a' },
				{ from: 'legacy', to: 'group-a' }
			]
		)
	).toEqual({ ok: true, value: undefined });
	expect(
		(await climbs.list())
			.map((row) => [row.id, row.groupId ?? row.id])
			.sort(([a], [b]) => a.localeCompare(b))
	).toEqual([
		['a', 'group-a'],
		['b', 'group-a'],
		['bridge:0-10', 'group-a'],
		['legacy', 'group-a']
	]);
});

it('replaces named-climb attempts once per track and track pass', async () => {
	const attempts = namedClimbAttemptRepository();
	const attempt = (id: string, trackId: string): StoredNamedClimbAttempt => ({
		id,
		trackId,
		namedClimbId: 'osm:test',
		name: 'Test climb',
		aliases: ['Test hill'],
		variant: 'North',
		country: 'BE',
		licence: 'ODbL-1.0',
		startIdx: 0,
		endIdx: 100,
		distanceM: 1000,
		riseM: null,
		elapsedMs: null,
		coverage: 1
	});
	expect(await attempts.replaceForTrack('track-1', [attempt('a', 'track-1')])).toEqual({
		ok: true,
		value: undefined
	});
	expect(await attempts.replaceForTrack('track-2', [attempt('b', 'track-2')])).toEqual({
		ok: true,
		value: undefined
	});
	expect(await attempts.replaceForTrack('track-1', [attempt('c', 'track-1')])).toEqual({
		ok: true,
		value: undefined
	});
	expect((await attempts.list()).map((row) => row.id).sort()).toEqual(['b', 'c']);
	expect(await attempts.get('b')).toMatchObject({ trackId: 'track-2' });
});

it('upserts segment rows with their history in one write each', async () => {
	const segments = segmentRepository();
	expect(
		await segments.save({
			id: 'seg-1',
			points: [
				{ lat: 0, lng: 0 },
				{ lat: 0.001, lng: 0 }
			],
			lengthM: 111,
			rides: [{ trackId: 'track-1', startedAt: 10, elapsedMs: 60_000 }]
		})
	).toEqual({ ok: true, value: undefined });
	expect(
		await segments.save({
			id: 'seg-1',
			points: [
				{ lat: 0, lng: 0 },
				{ lat: 0.001, lng: 0 }
			],
			lengthM: 111,
			rides: [{ trackId: 'track-1', startedAt: 10, elapsedMs: 60_000 }]
		})
	).toEqual({ ok: true, value: undefined });
	expect(await segments.list()).toHaveLength(1);
	expect(await segments.ids()).toEqual(['seg-1']);
	expect(await segments.get('seg-1')).toMatchObject({
		rides: [{ trackId: 'track-1', elapsedMs: 60_000 }]
	});
	// A missing ID is undefined, not an error and not a stand-in row.
	expect(await segments.get('seg-none')).toBeUndefined();
	// A recalculation empties the whole ledger, ride entries included.
	expect(await segments.clear()).toEqual({ ok: true, value: undefined });
	expect(await segments.ids()).toEqual([]);
});

it('reads one hill or a few rides through the indexes, also a climb from before groups', async () => {
	const climbs = climbRepository();
	await climbs.replaceForTrack('track-1', [climb('old', 'track-1')]);
	await climbs.replaceForTrack('track-2', [
		{ ...climb('b', 'track-2'), groupId: 'old' },
		{ ...climb('c', 'track-2'), groupId: 'c' }
	]);
	await climbs.replaceForTrack('track-3', [{ ...climb('d', 'track-3'), groupId: 'c' }]);
	const ids = (rows: StoredClimb[]) => rows.map((row) => row.id).sort();
	expect(ids(await climbs.inGroup('old'))).toEqual(['b', 'old']);
	expect(ids(await climbs.inGroup('c'))).toEqual(['c', 'd']);
	expect(await climbs.inGroup('none')).toEqual([]);
	expect(ids(await climbs.ofTracks(['track-1', 'track-3']))).toEqual(['d', 'old']);
	expect(await climbs.ofTracks([])).toEqual([]);
});
