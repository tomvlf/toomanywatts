// SPDX-License-Identifier: Apache-2.0
import { ok } from '$lib/shared-kernel/types';
import type { SportId } from '$lib/shared-kernel/sports';
import type { HeatmapLineRepository, StoredHeatmapLines } from '../../../analysis/domain/ports';
import { heatmapLinesCacheId } from '../../../analysis/domain/ports';
import { withTrainingDB } from '../db';
import { storageError } from '../errors';
import { withStorageWrite } from '../write-lock';

/** Cached line heatmap indexes in the shared training database, kept on this device only. */
export function heatmapLineRepository(): HeatmapLineRepository {
	return {
		/** Only the entry built from this exact input and version is a hit. */
		async get(sport: SportId, inputHash: string) {
			try {
				const stored = await withTrainingDB((db) =>
					db.get('analysis.heatmapLines', heatmapLinesCacheId(sport, inputHash))
				);
				return ok(stored ?? null);
			} catch (error) {
				return storageError('Reading the cached heatmap', error);
			}
		},
		/** This sport's live index at the current version, by key prefix. */
		async latest(sport: SportId) {
			try {
				const prefix = heatmapLinesCacheId(sport, '');
				const [row] = await withTrainingDB((db) =>
					db.getAll('analysis.heatmapLines', IDBKeyRange.bound(prefix, `${prefix}\uffff`), 1)
				);
				return ok(row ?? null);
			} catch (error) {
				return storageError('Reading the cached heatmap', error);
			}
		},
		/** Whether any index is cached; counts keys only. */
		async hasAny() {
			try {
				return ok((await withTrainingDB((db) => db.count('analysis.heatmapLines'))) > 0);
			} catch (error) {
				return storageError('Reading the cached heatmap', error);
			}
		},
		/** Replace this sport's entry in one write; other sports stay. */
		async save(entry: StoredHeatmapLines) {
			try {
				await withStorageWrite(() =>
					withTrainingDB(async (db) => {
						const tx = db.transaction('analysis.heatmapLines', 'readwrite');
						const keys = await tx.store.getAllKeys();
						await Promise.all([
							tx.done,
							...keys
								.filter((key) => key !== entry.id && String(key).split(':')[2] === entry.sport)
								.map((key) => tx.store.delete(key)),
							tx.store.put(entry)
						]);
					})
				);
				return ok(undefined);
			} catch (error) {
				return storageError('Saving the cached heatmap', error);
			}
		},
		/** Drop every cached index; derived data, so no confirmation is required. */
		async clear() {
			try {
				await withStorageWrite(() =>
					withTrainingDB(async (db) => {
						const tx = db.transaction('analysis.heatmapLines', 'readwrite');
						await Promise.all([tx.done, tx.store.clear()]);
					})
				);
				return ok(undefined);
			} catch (error) {
				return storageError('Clearing the cached heatmaps', error);
			}
		}
	};
}
