// SPDX-License-Identifier: Apache-2.0
import { ok } from '$lib/shared-kernel/types';
import type {
	HeatmapRepository,
	HeatmapSelection,
	StoredHeatmap
} from '../../../analysis/domain/ports';
import { heatmapCacheId } from '../../../analysis/domain/ports';
import { withTrainingDB } from '../db';
import { storageError } from '../errors';
import { withStorageWrite } from '../write-lock';

/** One live cache entry per sport and resolution; a changed input hash supersedes the old one. */
const slot = (entry: { sport: string; resolution: number }) => `${entry.resolution}:${entry.sport}`;

/** Cached heat cells in the shared training database. */
export function heatmapRepository(): HeatmapRepository {
	return {
		/** Only the entry built from this exact input is a hit; stale inputs miss. */
		async get(selection: HeatmapSelection, inputHash: string) {
			try {
				const stored = await withTrainingDB((db) =>
					db.get('analysis.heatmap', heatmapCacheId(selection, inputHash))
				);
				// The port promises null for a miss; IndexedDB's missing value is undefined.
				return ok(stored ?? null);
			} catch (error) {
				return storageError('Reading the cached heatmap', error);
			}
		},
		/** The live entry of one selection by key prefix, without knowing its input hash. */
		async latest(selection: HeatmapSelection) {
			try {
				const prefix = `${slot(selection)}:`;
				const [row] = await withTrainingDB((db) =>
					db.getAll('analysis.heatmap', IDBKeyRange.bound(prefix, `${prefix}\uffff`), 1)
				);
				return ok(row ?? null);
			} catch (error) {
				return storageError('Reading the cached heatmap', error);
			}
		},
		/** Replace this selection's entry in one batched write; other selections stay. */
		async save(entry: StoredHeatmap) {
			try {
				await withStorageWrite(() =>
					withTrainingDB(async (db) => {
						const tx = db.transaction('analysis.heatmap', 'readwrite');
						const rows = await tx.store.getAll();
						await Promise.all([
							tx.done,
							...rows
								.filter((row) => slot(row) === slot(entry) && row.id !== entry.id)
								.map((row) => tx.store.delete(row.id)),
							tx.store.put({ ...entry })
						]);
					})
				);
				return ok(undefined);
			} catch (error) {
				return storageError('Saving the cached heatmap', error);
			}
		},
		/** Drop every cached selection; derived data, so no confirmation is required. */
		async clear() {
			try {
				await withStorageWrite(() =>
					withTrainingDB(async (db) => {
						const tx = db.transaction('analysis.heatmap', 'readwrite');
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
