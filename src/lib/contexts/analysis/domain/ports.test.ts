// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import {
	memoryClimbRepository,
	memorySegmentRepository,
	type StoredClimb,
	type StoredSegment
} from './ports';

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

it('replaces only the named track climbs and keeps the other tracks intact', async () => {
	const repo = memoryClimbRepository([climb('a', 'track-1'), climb('b', 'track-2')]);
	expect(await repo.replaceForTrack('track-1', [climb('c', 'track-1')])).toEqual({
		ok: true,
		value: undefined
	});
	expect(repo.rows().map((row) => row.id)).toEqual(['b', 'c']);
	expect(await repo.get('b')).toMatchObject({ id: 'b' });
	// An empty replacement clears the track's rows rather than leaving stale climbs.
	expect(await repo.replaceForTrack('track-1', [])).toEqual({ ok: true, value: undefined });
	expect(repo.rows().map((row) => row.id)).toEqual(['b']);
});

it('reassigns stored group members when replacing a bridging ride', async () => {
	const repo = memoryClimbRepository([
		{ ...climb('a', 'track-1'), groupId: 'group-a' },
		{ ...climb('b', 'track-2'), groupId: 'group-b' },
		climb('legacy', 'track-3')
	]);

	expect(
		await repo.replaceForTrack(
			'track-4',
			[{ ...climb('bridge', 'track-4'), groupId: 'group-a' }],
			[
				{ from: 'group-b', to: 'group-a' },
				{ from: 'legacy', to: 'group-a' }
			]
		)
	).toEqual({ ok: true, value: undefined });
	expect(repo.rows().map((row) => [row.id, row.groupId ?? row.id])).toEqual([
		['a', 'group-a'],
		['b', 'group-a'],
		['legacy', 'group-a'],
		['bridge', 'group-a']
	]);
});

it('upserts segment rows by ID and reads them back', async () => {
	const segment: StoredSegment = {
		id: 'seg-1',
		points: [{ lat: 0, lng: 0 }],
		lengthM: 1000,
		rides: [{ trackId: 'track-1', startedAt: 10, elapsedMs: 120_000 }]
	};
	const repo = memorySegmentRepository([segment]);
	expect(await repo.save({ ...segment, rides: [] })).toEqual({
		ok: true,
		value: undefined
	});
	expect(repo.rows()).toHaveLength(1);
	expect(await repo.ids()).toEqual(['seg-1']);
	expect(await repo.get('seg-1')).toMatchObject({ rides: [] });
	expect(await repo.list()).toHaveLength(1);
});
