// SPDX-License-Identifier: Apache-2.0
/**
 * @file Stores the prepared heatmap, so the page can open quickly.
 */

import { ok } from '$lib/shared-kernel/types';
import type { HeatmapOverviewRepository } from '../../../analysis/domain/ports';
import { heatmapDetailId, heatmapOverviewId } from '../../../analysis/domain/ports';
import { withTrainingDB } from '../db';
import { storageError } from '../errors';
import { withStorageWrite } from '../write-lock';

/** The drawer it is kept in. */
const store = 'analysis.heatmapMaps';

/** Heatmap overviews and their street detail in the shared training database, kept on this device only. */
export function heatmapOverviewRepository(): HeatmapOverviewRepository {
	return {
		/** True when the stored map was made from exactly these activities. */
		async has(sport, inputHash) {
			try {
				const id = heatmapOverviewId(sport, inputHash);
				return ok((await withTrainingDB((db) => db.count(store, id))) > 0);
			} catch (error) {
				return storageError('Reading the heatmap overview', error);
			}
		},
		/** The stored map of a sport. */
		async latest(sport) {
			try {
				const prefix = heatmapOverviewId(sport, '');
				const [row] = await withTrainingDB((db) =>
					db.getAll(store, IDBKeyRange.bound(prefix, `${prefix}\uffff`), 1)
				);
				return ok(row && 'gainKm' in row ? row : null);
			} catch (error) {
				return storageError('Reading the heatmap overview', error);
			}
		},
		/** The sports that have a stored map. */
		async sports() {
			try {
				const keys = await withTrainingDB((db) => db.getAllKeys(store));
				return ok(
					keys
						.map((key) => ({ key: String(key), sport: String(key).split(':')[2] }))
						.filter(({ key, sport }) => sport && key.startsWith(heatmapOverviewId(sport, '')))
						.map(({ sport }) => sport)
				);
			} catch (error) {
				return storageError('Reading the heatmap overviews', error);
			}
		},
		/** One detailed piece of the map. */
		async detail(overviewId, piece) {
			try {
				const row = await withTrainingDB((db) => db.get(store, heatmapDetailId(overviewId, piece)));
				return ok(row && 'piece' in row ? row : null);
			} catch (error) {
				return storageError('Reading the street detail', error);
			}
		},
		/** Stores a map with its detailed pieces, in place of the old one. */
		async save(overview, details) {
			try {
				await withStorageWrite(() =>
					withTrainingDB(async (db) => {
						const tx = db.transaction(store, 'readwrite');
						// A failed write below reports itself; this only keeps it from reporting twice.
						tx.done.catch(() => {});
						const keys = await tx.store.getAllKeys();
						// IDs read `<kind>:v<version>:<sport>:<hash>`: older versions go too.
						const old = keys.filter((key) => String(key).split(':')[2] === overview.sport);
						await Promise.all(old.map((key) => tx.store.delete(key)));
						// One at a time: copying them all in one go would hold up the page.
						for (const row of [...details, overview]) await tx.store.put(row);
						await tx.done;
					})
				);
				return ok(undefined);
			} catch (error) {
				return storageError('Saving the heatmap overview', error);
			}
		},
		/** Removes all maps. */
		async clear() {
			try {
				await withStorageWrite(() => withTrainingDB((db) => db.clear(store)));
				return ok(undefined);
			} catch (error) {
				return storageError('Clearing the heatmap overviews', error);
			}
		}
	};
}
