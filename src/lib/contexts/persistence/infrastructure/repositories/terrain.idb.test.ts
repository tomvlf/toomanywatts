// SPDX-License-Identifier: Apache-2.0
import { deleteDB } from 'idb';
import { afterEach, expect, it } from 'vitest';
import type { StoredClimb } from '../../../analysis/domain/ports';
import { climbRepository, segmentRepository } from './terrain.idb';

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
	expect(await climbs.replaceForTrack('track-1', [climb('a', 'track-1'), climb('b', 'track-1')])).toEqual({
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

it('upserts segment rows with their history in one write each', async () => {
	const segments = segmentRepository();
	expect(
		await segments.save({
			id: 'seg-1',
			points: [{ lat: 0, lng: 0 }, { lat: 0.001, lng: 0 }],
			lengthM: 111,
			rides: [{ trackId: 'track-1', startedAt: 10, elapsedMs: 60_000 }]
		})
	).toEqual({ ok: true, value: undefined });
	expect(
		await segments.save({
			id: 'seg-1',
			points: [{ lat: 0, lng: 0 }, { lat: 0.001, lng: 0 }],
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
