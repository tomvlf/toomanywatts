// SPDX-License-Identifier: Apache-2.0
/**
 * @file Stores hand-entered swims and refreshes their summaries in one local transaction.
 */

import { err, ok } from '$lib/shared-kernel/types';
import { sportId } from '$lib/shared-kernel/sports';
import type { TypedSwimWriter } from '../../../analysis/domain/ports';
import { jobId } from '../../../analysis/application/dto';
import { withTrainingDB } from '../db';
import { keepSummaries } from '../digests';
import { abortTransaction, storageError } from '../errors';
import { withStorageWrite } from '../write-lock';

/** Create the IndexedDB writer for hand-entered swims. */
export function typedSwimWriter(): TypedSwimWriter {
	return {
		/** Save a typed swim, clear its stale load job, and update summaries atomically. */
		async save(recording) {
			if (recording.typed !== true || sportId(recording.sport) !== 'swim')
				return err('Only a typed swim can be saved here.');
			try {
				return await withStorageWrite(() =>
					withTrainingDB(async (db) => {
						const tx = db.transaction(
							['analysis.recordings', 'analysis.digests', 'analysis.jobs'],
							'readwrite'
						);
						/** Write the recording, job removal, and digest changes in this transaction. */
						const write = async () => {
							await tx.objectStore('analysis.recordings').add(recording);
							await tx.objectStore('analysis.jobs').delete(jobId('performance', recording.id));
							await keepSummaries(tx, [recording]);
							return ok(undefined);
						};
						const [result] = await Promise.all([
							write().catch((error: unknown) => {
								abortTransaction(tx);
								throw error;
							}),
							tx.done
						]);
						return result;
					})
				);
			} catch (error) {
				return storageError('Saving the typed swim', error);
			}
		}
	};
}
