// SPDX-License-Identifier: Apache-2.0
/**
 * @file Stores what the athlete says about themselves: how they slept, their thresholds and weight, and
 * how heavy a session felt.
 */

import { ok } from '$lib/shared-kernel/types';
import type {
	MorningReadingRepository,
	RecordingCoverageRepository,
	SessionEffortWriter,
	ThresholdHistoryRepository,
	WellnessRepository
} from '../../../analysis/domain/ports';
import { withTrainingDB } from '../db';
import { abortTransaction, storageError } from '../errors';
import { keepSummaries } from '../digests';
import { sharedRows } from '../shared-rows';
import { withStorageWrite } from '../write-lock';

// The coverage store holds a single row under the key the Analysis model fixes.
const recordingCoverageId: Parameters<RecordingCoverageRepository['save']>[0]['id'] =
	'recording-coverage';

/** Store one Hooper check-in per UTC date; a later save replaces that day's answers. */
export function wellnessRepository(): WellnessRepository {
	return {
		list: () => withTrainingDB((db) => db.getAll('analysis.wellness')),
		get: (id) => withTrainingDB((db) => db.get('analysis.wellness', id)),
		/** Stores how the athlete feels today. */
		async save(checkIn) {
			try {
				await withStorageWrite(() => withTrainingDB((db) => db.put('analysis.wellness', checkIn)));
				return ok(undefined);
			} catch (error) {
				return storageError('Saving the wellness check-in', error);
			}
		}
	};
}

/** Store overnight readings per local day; one batch writes every changed day. */
export function morningReadingRepository(): MorningReadingRepository {
	return {
		list: () => withTrainingDB((db) => db.getAll('analysis.morning')),
		get: (id) => withTrainingDB((db) => db.get('analysis.morning', id)),
		/** Stores several mornings at once. */
		async saveAll(readings) {
			try {
				await withStorageWrite(() =>
					withTrainingDB(async (db) => {
						const tx = db.transaction('analysis.morning', 'readwrite');
						await Promise.all([...readings.map((reading) => tx.store.put(reading)), tx.done]);
					})
				);
				return ok(undefined);
			} catch (error) {
				return storageError('Saving the morning readings', error);
			}
		}
	};
}

/** All thresholds, read once for everyone who asks. */
const listThresholds = sharedRows('analysis.thresholds', () =>
	withTrainingDB((db) => db.getAll('analysis.thresholds'))
);

/** Store dated threshold calibrations; a same-sport, same-date save replaces the entry. */
export function thresholdHistoryRepository(): ThresholdHistoryRepository {
	return {
		list: listThresholds,
		get: (id) => withTrainingDB((db) => db.get('analysis.thresholds', id)),
		/** Stores one threshold. */
		async save(entry) {
			try {
				await withStorageWrite(() => withTrainingDB((db) => db.put('analysis.thresholds', entry)));
				return ok(undefined);
			} catch (error) {
				return storageError('Saving the threshold entry', error);
			}
		},
		/** Changes several thresholds at once: all or none. */
		async update(ids, change) {
			try {
				return await withStorageWrite(() =>
					withTrainingDB(async (db) => {
						const tx = db.transaction('analysis.thresholds', 'readwrite');
						/** Reads each one, changes it and writes it back; counts the written ones. */
						const update = async () => {
							let written = 0;
							for (const id of ids) {
								const next = change(await tx.store.get(id), id);
								if (!next) continue;
								await tx.store.put(next);
								written++;
							}
							return ok(written);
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
				return storageError('Saving the threshold entries', error);
			}
		},
		/** Removes one threshold; false when it did not exist. */
		async remove(id) {
			try {
				return await withStorageWrite(() =>
					withTrainingDB(async (db) => {
						const tx = db.transaction('analysis.thresholds', 'readwrite');
						/** Looks first whether it exists, then removes it. */
						const update = async () => {
							if (!(await tx.store.getKey(id))) return ok(false);
							await tx.store.delete(id);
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
				return storageError('Removing the threshold entry', error);
			}
		}
	};
}

/** Keep the single recording-coverage declaration under a fixed key. */
export function recordingCoverageRepository(): RecordingCoverageRepository {
	return {
		/** From which day on every activity is in the app. */
		async get() {
			try {
				return ok(
					(await withTrainingDB((db) => db.get('analysis.coverage', recordingCoverageId))) ?? null
				);
			} catch (error) {
				return storageError('Reading recording coverage', error);
			}
		},
		/** Stores that day. */
		async save(coverage) {
			try {
				await withStorageWrite(() => withTrainingDB((db) => db.put('analysis.coverage', coverage)));
				return ok(undefined);
			} catch (error) {
				return storageError('Saving recording coverage', error);
			}
		},
		/** Removes that day. */
		async clear() {
			try {
				await withStorageWrite(() =>
					withTrainingDB((db) => db.delete('analysis.coverage', recordingCoverageId))
				);
				return ok(undefined);
			} catch (error) {
				return storageError('Withdrawing recording coverage', error);
			}
		}
	};
}

/** Change only session RPE on an existing recording, in one read-write transaction. */
export function sessionEffortWriter(): SessionEffortWriter {
	return {
		/** Stores how hard the athlete found an activity. */
		async rate(recordingId, sessionRpe) {
			try {
				return await withStorageWrite(() =>
					withTrainingDB(async (db) => {
						const tx = db.transaction(['analysis.recordings', 'analysis.digests'], 'readwrite');
						/** Writes the score to the activity and to its short summary, so both agree. */
						const update = async () => {
							const recordings = tx.objectStore('analysis.recordings');
							const recording = await recordings.get(recordingId);
							if (!recording) return ok(false);
							const rated = { ...recording, sessionRpe };
							await recordings.put(rated);
							await keepSummaries(tx, [rated]);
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
				return storageError('Saving session RPE', error);
			}
		}
	};
}
