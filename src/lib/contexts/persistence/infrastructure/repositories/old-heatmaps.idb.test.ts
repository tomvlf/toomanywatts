// SPDX-License-Identifier: Apache-2.0
import { deleteDB } from 'idb';
import { afterEach, expect, it } from 'vitest';
import { ok } from '$lib/shared-kernel/types';
import { withTrainingDB } from '../db';
import { oldHeatmaps } from './old-heatmaps.idb';

afterEach(async () => deleteDB('tmw'));

const stores = ['analysis.heatmap', 'analysis.heatmapLines'] as const;
const rows = () => withTrainingDB((db) => Promise.all(stores.map((store) => db.count(store))));

it.each(stores)('empties the old heatmap data, also when only %s has any', async (store) => {
	await withTrainingDB((db) => db.put(store, { id: 'old' }));
	await withTrainingDB((db) =>
		db.put('analysis.heatmapMaps', { id: 'overview:v2:all:x' } as never)
	);
	expect(await oldHeatmaps().clear()).toEqual(ok(undefined));
	expect(await rows()).toEqual([0, 0]);
	// The maps the page reads stay.
	expect(await withTrainingDB((db) => db.count('analysis.heatmapMaps'))).toBe(1);
	expect(await oldHeatmaps().clear()).toEqual(ok(undefined));
});
