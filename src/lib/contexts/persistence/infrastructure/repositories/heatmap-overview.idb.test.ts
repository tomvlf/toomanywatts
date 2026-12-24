// SPDX-License-Identifier: Apache-2.0
import { deleteDB } from 'idb';
import { afterEach, expect, it } from 'vitest';
import { ok } from '$lib/shared-kernel/types';
import {
	heatmapDetailId,
	heatmapOverviewId,
	type StoredHeatmapDetail,
	type StoredHeatmapOverview
} from '../../../analysis/domain/ports';
import { withTrainingDB } from '../db';
import { heatmapOverviewRepository } from './heatmap-overview.idb';

afterEach(async () => deleteDB('tmw'));

const row = (sport: string, hash: string): StoredHeatmapOverview => ({
	id: heatmapOverviewId(sport, hash),
	builtAt: 1,
	sport,
	firstMonth: 24_288,
	months: 1,
	coords: Int32Array.from([1, 2, 3, 4]),
	starts: Uint32Array.from([0]),
	fresh: Uint8Array.from([1]),
	ends: Uint32Array.from([1]),
	gainKm: Float32Array.from([1.5]),
	undated: { activities: 0, km: 0 },
	home: { west: 0, north: 0, east: 1, south: 1 },
	all: { west: 0, north: 0, east: 1, south: 1 },
	pieces: Uint32Array.from([7, 8]),
	capped: false
});
const detail = (sport: string, hash: string, piece = 7): StoredHeatmapDetail => ({
	id: heatmapDetailId(heatmapOverviewId(sport, hash), piece),
	piece,
	coords: Uint16Array.from([1, 2, 3, 4]),
	starts: Uint32Array.from([0]),
	fresh: Uint8Array.from([1]),
	ends: Uint32Array.from([1])
});

it('keeps typed arrays, and one live overview per sport', async () => {
	const overviews = heatmapOverviewRepository();
	expect(await overviews.sports()).toEqual(ok([]));
	expect(await overviews.latest('ride')).toEqual(ok(null));
	await overviews.save(row('ride', 'aaa'), [detail('ride', 'aaa')]);
	await overviews.save(row('run', 'ccc'), [detail('run', 'ccc')]);
	await overviews.save(row('ride', 'bbb'), [detail('ride', 'bbb')]);
	expect(await overviews.sports()).toEqual(ok(['ride', 'run']));
	expect(await overviews.has('ride', 'aaa')).toEqual(ok(false));
	expect(await overviews.has('ride', 'bbb')).toEqual(ok(true));
	const read = await overviews.latest('ride');
	if (!read.ok || !read.value) throw Error('missing');
	expect(read.value.coords).toBeInstanceOf(Int32Array);
	expect([...read.value.gainKm]).toEqual([1.5]);
	expect(await overviews.has('run', 'ccc')).toEqual(ok(true));
	expect(await overviews.clear()).toEqual(ok(undefined));
	expect(await overviews.sports()).toEqual(ok([]));
});

it('does not serve an older version, and replaces it on the next save', async () => {
	const overviews = heatmapOverviewRepository();
	await overviews.save({ ...row('ride', 'aaa'), id: 'overview:v0:ride:aaa' }, []);
	expect(await overviews.latest('ride')).toEqual(ok(null));
	// An update has to notice that nothing usable is there.
	expect(await overviews.sports()).toEqual(ok([]));
	await overviews.save(row('ride', 'aaa'), [detail('ride', 'aaa')]);
	expect(await withTrainingDB((db) => db.getAllKeys('analysis.heatmapMaps'))).toEqual([
		detail('ride', 'aaa').id,
		heatmapOverviewId('ride', 'aaa')
	]);
});

it('keeps street detail piece by piece, and drops it with its overview', async () => {
	const overviews = heatmapOverviewRepository();
	const old = heatmapOverviewId('ride', 'aaa');
	await overviews.save(row('ride', 'aaa'), [detail('ride', 'aaa'), detail('ride', 'aaa', 8)]);
	await overviews.save(row('run', 'ccc'), [detail('run', 'ccc')]);
	const read = await overviews.detail(old, 8);
	if (!read.ok || !read.value) throw Error('missing');
	expect(read.value.coords).toBeInstanceOf(Uint16Array);
	expect(await overviews.detail(old, 9)).toEqual(ok(null));
	await overviews.save(row('ride', 'bbb'), [detail('ride', 'bbb')]);
	expect(await overviews.detail(old, 7)).toEqual(ok(null));
	expect(await overviews.detail(heatmapOverviewId('run', 'ccc'), 7)).toMatchObject({
		value: { piece: 7 }
	});
	expect(await overviews.sports()).toEqual(ok(['ride', 'run']));
});
