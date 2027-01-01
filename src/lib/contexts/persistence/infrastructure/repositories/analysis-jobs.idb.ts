// SPDX-License-Identifier: Apache-2.0
/**
 * @file Stores what still has to be analysed, and the results.
 */

import { ok } from '$lib/shared-kernel/types';
import type {
	AnalysisJobRepository,
	RecordingAnalysisWriter,
	RecordingSamplesReader
} from '../../../analysis/domain/ports';
import { withTrainingDB } from '../db';
import { abortTransaction, storageError } from '../errors';
import { keepSummaries } from '../digests';
import { sharedRows } from '../shared-rows';
import { withStorageWrite } from '../write-lock';

/** All jobs, read once for everyone who asks. */
const listJobs = sharedRows('analysis.jobs', () =>
	withTrainingDB((db) => db.getAll('analysis.jobs'))
);

/**
 * Background analysis jobs, plus key-only reads of the recordings and tracks they cover;
 * tracks are listed in start order, read from the identity index without their points.
 */
export function analysisJobRepository(): AnalysisJobRepository {
	return {
		/** All jobs. */
		async list() {
			try {
				return ok(await listJobs());
			} catch (error) {
				return storageError('Reading the analysis queue', error);
			}
		},
		/** The jobs that still have to be done. */
		async unfinished() {
			try {
				return ok(
					await withTrainingDB(async (db) => {
						const state = db.transaction('analysis.jobs').store.index('state');
						return (await Promise.all([state.getAll('pending'), state.getAll('failed')])).flat();
					})
				);
			} catch (error) {
				return storageError('Reading the analysis queue', error);
			}
		},
		/** The ids of all activities and tracks, without reading their contents. */
		async sources() {
			try {
				// Keys only: listing samples or points here would defeat the queue's purpose.
				return await withTrainingDB(async (db) => {
					const tx = db.transaction(['analysis.recordings', 'outdoor.tracks']);
					const tracks = tx.objectStore('outdoor.tracks');
					const [recordings, started, all] = await Promise.all([
						tx.objectStore('analysis.recordings').getAll(),
						// Primary keys in (startedAt, sport) order: track start order for the ledger.
						tracks.index('identity').getAllKeys(),
						tracks.getAllKeys()
					]);
					// Rows without a start time are not indexed; they follow in key order.
					const dated = new Set(started);
					return ok({
						performance: recordings.flatMap((row) => (row.typed ? [] : [row.id])),
						terrain: [...started, ...all.filter((id) => !dated.has(id))],
						named: [...started, ...all.filter((id) => !dated.has(id))]
					});
				});
			} catch (error) {
				return storageError('Reading the stored activities', error);
			}
		},
		/** Adds, changes and removes jobs in one go. */
		async apply({ upsert, remove }) {
			try {
				await withStorageWrite(() =>
					withTrainingDB(async (db) => {
						const tx = db.transaction('analysis.jobs', 'readwrite');
						await Promise.all([
							tx.done,
							...remove.map((id) => tx.store.delete(id)),
							...upsert.map((job) => tx.store.put({ ...job }))
						]);
					})
				);
				return ok(undefined);
			} catch (error) {
				return storageError('Updating the analysis queue', error);
			}
		}
	};
}

/** Store one recording's analysis and its finished job together, or neither. */
export function recordingAnalysisWriter(): RecordingAnalysisWriter {
	return {
		/** Stores the numbers of an activity and its job together: both or neither. */
		async save(recordingId, analysis, job) {
			try {
				return await withStorageWrite(() =>
					withTrainingDB(async (db) => {
						const tx = db.transaction(
							['analysis.recordings', 'analysis.jobs', 'analysis.digests'],
							'readwrite'
						);
						/** Writes only when the activity still exists; its job is removed otherwise. */
						const update = async () => {
							const recording = await tx.objectStore('analysis.recordings').get(recordingId);
							if (!recording || recording.typed) {
								await tx.objectStore('analysis.jobs').delete(job.id);
								return ok(false);
							}
							const analyzed = { ...recording, ...analysis };
							await tx.objectStore('analysis.recordings').put(analyzed);
							await keepSummaries(tx, [analyzed]);
							await tx.objectStore('analysis.jobs').put({ ...job });
							return ok(true);
						};
						const [result] = await Promise.all([
							update().catch((error: unknown) => {
								abortTransaction(tx);
								throw error;
							}),
							tx.done
						]);
						return result;
					})
				);
			} catch (error) {
				return storageError('Saving the activity analysis', error);
			}
		}
	};
}

/** Per-second samples of one recording, read only by the analysis that needs them. */
export function recordingSamplesReader(): RecordingSamplesReader {
	return {
		/** The samples of one activity. */
		async get(recordingId) {
			try {
				return await withTrainingDB(async (db) => {
					const row = await db.get('analysis.samples', recordingId);
					if (row) return ok(row.samples);
					// A row written before the split still holds its samples inline.
					const legacy = await db.get('analysis.recordings', recordingId);
					return ok(legacy?.samples ?? null);
				});
			} catch (error) {
				return storageError('Reading the recorded samples', error);
			}
		}
	};
}
