// SPDX-License-Identifier: Apache-2.0
import { ok } from '$lib/shared-kernel/types';
import type { HeatmapOverviewRepository } from '../../../analysis/domain/ports';
import { heatmapOverviewId } from '../../../analysis/domain/ports';
import { withTrainingDB } from '../db';
import { storageError } from '../errors';
import { withStorageWrite } from '../write-lock';

const store = 'analysis.heatmapMaps';

/** Heatmap overviews in the shared training database, kept on this device only. */
export function heatmapOverviewRepository(): HeatmapOverviewRepository {
	return {
		async has(sport, inputHash) {
			try {
				const id = heatmapOverviewId(sport, inputHash);
				return ok((await withTrainingDB((db) => db.count(store, id))) > 0);
			} catch (error) {
				return storageError('Reading the heatmap overview', error);
			}
		},
		async latest(sport) {
			try {
				const prefix = heatmapOverviewId(sport, '');
				const [row] = await withTrainingDB((db) =>
					db.getAll(store, IDBKeyRange.bound(prefix, `${prefix}\uffff`), 1)
				);
				return ok(row ?? null);
			} catch (error) {
				return storageError('Reading the heatmap overview', error);
			}
		},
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
		async hasAny() {
			try {
				return ok((await withTrainingDB((db) => db.count(store))) > 0);
			} catch (error) {
				return storageError('Reading the heatmap overview', error);
			}
		},
		async save(overview) {
			try {
				await withStorageWrite(() =>
					withTrainingDB(async (db) => {
						const tx = db.transaction(store, 'readwrite');
						const keys = await tx.store.getAllKeys();
						// IDs read `overview:v<version>:<sport>:<hash>`: older versions go too.
						const old = keys.filter((key) => {
							const [kind, , sport] = String(key).split(':');
							return kind === 'overview' && sport === overview.sport && key !== overview.id;
						});
						await Promise.all([
							tx.done,
							...old.map((key) => tx.store.delete(key)),
							tx.store.put(overview)
						]);
					})
				);
				return ok(undefined);
			} catch (error) {
				return storageError('Saving the heatmap overview', error);
			}
		},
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
