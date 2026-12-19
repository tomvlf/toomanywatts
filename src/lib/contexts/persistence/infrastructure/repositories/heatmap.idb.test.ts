// SPDX-License-Identifier: Apache-2.0
import { deleteDB } from 'idb';
import { afterEach, expect, it } from 'vitest';
import type { StoredHeatmap } from '../../../analysis/domain/ports';
import { heatmapRepository } from './heatmap.idb';

afterEach(async () => deleteDB('tmw'));

const entry = (hash: string, builtAt = 1): StoredHeatmap => ({
	id: `0.01:ride:${hash}`,
	sport: 'ride',
	resolution: 0.01,
	inputHash: hash,
	cells: [
		{
			gridKey: '0:0',
			count: 2,
			avgSpeed: null,
			bounds: { south: 0, west: 0, north: 0.01, east: 0.01 }
		}
	],
	total: 2,
	capped: false,
	builtAt
});

it('returns only the entry built from this exact input and misses stale hashes', async () => {
	const heatmap = heatmapRepository();
	expect(await heatmap.get({ sport: 'ride', resolution: 0.01 }, 'aaa')).toEqual({
		ok: true,
		value: null
	});
	expect(await heatmap.save(entry('aaa'))).toEqual({ ok: true, value: undefined });
	expect(await heatmap.get({ sport: 'ride', resolution: 0.01 }, 'aaa')).toMatchObject({
		ok: true,
		value: { inputHash: 'aaa' }
	});
	// A saved track changes the input hash: the old cells are not presented as current.
	expect(await heatmap.get({ sport: 'ride', resolution: 0.01 }, 'bbb')).toEqual({
		ok: true,
		value: null
	});
});

it('keeps one live entry per selection and clears every cached selection', async () => {
	const heatmap = heatmapRepository();
	await heatmap.save(entry('aaa'));
	await heatmap.save(entry('bbb', 2));
	await heatmap.save({ ...entry('aaa'), resolution: 0.02, id: '0.02:ride:aaa' });
	expect(await heatmap.get({ sport: 'ride', resolution: 0.01 }, 'bbb')).toMatchObject({
		ok: true,
		value: { inputHash: 'bbb', builtAt: 2 }
	});
	// The superseded 'aaa' entry of the same selection is gone; other resolutions stay.
	expect(await heatmap.get({ sport: 'ride', resolution: 0.01 }, 'aaa')).toEqual({
		ok: true,
		value: null
	});
	expect(await heatmap.get({ sport: 'ride', resolution: 0.02 }, 'aaa')).toMatchObject({
		ok: true,
		value: { resolution: 0.02 }
	});
	expect(await heatmap.clear()).toEqual({ ok: true, value: undefined });
	expect(await heatmap.get({ sport: 'ride', resolution: 0.02 }, 'aaa')).toEqual({
		ok: true,
		value: null
	});
});

it('finds the live entry of a selection without its input hash', async () => {
	const heatmap = heatmapRepository();
	expect(await heatmap.latest({ sport: 'ride', resolution: 0.01 })).toEqual({
		ok: true,
		value: null
	});
	await heatmap.save(entry('aaa'));
	await heatmap.save({ ...entry('ccc'), resolution: 0.02, id: '0.02:ride:ccc' });
	expect(await heatmap.latest({ sport: 'ride', resolution: 0.01 })).toMatchObject({
		ok: true,
		value: { inputHash: 'aaa' }
	});
	expect(await heatmap.latest({ sport: 'ride', resolution: 0.02 })).toMatchObject({
		ok: true,
		value: { inputHash: 'ccc' }
	});
	expect(await heatmap.latest({ sport: 'run', resolution: 0.01 })).toEqual({
		ok: true,
		value: null
	});
});
