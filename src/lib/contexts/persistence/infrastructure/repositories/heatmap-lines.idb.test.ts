// SPDX-License-Identifier: Apache-2.0
import { deleteDB } from 'idb';
import { afterEach, expect, it } from 'vitest';
import type { StoredHeatmapLines } from '../../../analysis/domain/ports';
import { heatmapLinesCacheId } from '../../../analysis/domain/ports';
import { heatmapLineRepository } from './heatmap-lines.idb';

afterEach(async () => deleteDB('tmw'));

const entry = (sport: string, hash: string): StoredHeatmapLines => ({
	id: heatmapLinesCacheId(sport, hash),
	version: 1,
	inputHash: hash,
	builtAt: 1,
	sport,
	fixes: 2,
	capped: false,
	bands: [
		{
			minZoom: 0,
			maxZoom: 9,
			bucketZoom: 6,
			tolerancePx: 1,
			points: 2,
			capped: false,
			buckets: [
				{
					x: 1,
					y: 2,
					coords: Float32Array.from([0.25, 0.5, 0.75, 0.5]),
					runs: Uint32Array.from([0])
				}
			]
		}
	]
});

it('stores typed-array buckets and serves only the exact input', async () => {
	const lines = heatmapLineRepository();
	expect(await lines.get('ride', 'aaa')).toEqual({ ok: true, value: null });
	expect(await lines.save(entry('ride', 'aaa'))).toEqual({ ok: true, value: undefined });
	const read = await lines.get('ride', 'aaa');
	if (!read.ok || !read.value) throw Error('missing');
	const bucket = read.value.bands[0].buckets[0];
	expect(bucket.coords).toBeInstanceOf(Float32Array);
	expect([...bucket.coords]).toEqual([0.25, 0.5, 0.75, 0.5]);
	expect([...bucket.runs]).toEqual([0]);
	expect(await lines.get('ride', 'bbb')).toEqual({ ok: true, value: null });
});

it('keeps one entry per sport and clears them all', async () => {
	const lines = heatmapLineRepository();
	await lines.save(entry('ride', 'aaa'));
	await lines.save(entry('run', 'ccc'));
	await lines.save(entry('ride', 'bbb'));
	expect(await lines.get('ride', 'aaa')).toEqual({ ok: true, value: null });
	expect((await lines.get('ride', 'bbb')).ok && (await lines.get('ride', 'bbb'))).toMatchObject({
		value: { inputHash: 'bbb' }
	});
	expect(await lines.get('run', 'ccc')).toMatchObject({ ok: true, value: { sport: 'run' } });
	expect(await lines.clear()).toEqual({ ok: true, value: undefined });
	expect(await lines.get('run', 'ccc')).toEqual({ ok: true, value: null });
});

it('finds the latest entry of a sport without its input hash', async () => {
	const lines = heatmapLineRepository();
	expect(await lines.hasAny()).toEqual({ ok: true, value: false });
	expect(await lines.latest('ride')).toEqual({ ok: true, value: null });
	await lines.save(entry('ride', 'aaa'));
	await lines.save(entry('run', 'ccc'));
	expect(await lines.latest('ride')).toMatchObject({ ok: true, value: { inputHash: 'aaa' } });
	expect(await lines.latest('run')).toMatchObject({ ok: true, value: { inputHash: 'ccc' } });
	expect(await lines.hasAny()).toEqual({ ok: true, value: true });
});
