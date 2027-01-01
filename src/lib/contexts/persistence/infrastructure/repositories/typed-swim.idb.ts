// SPDX-License-Identifier: Apache-2.0
/**
 * @file Stores hand-entered swims and refreshes their summaries in one local transaction.
 */

import { err, ok } from '$lib/shared-kernel/types';
import { sportId } from '$lib/shared-kernel/sports';
import { TYPED_SWIM_PREFIX } from '$lib/shared-kernel/typed-swim';
import type { TypedSwimWriter } from '../../../analysis/domain/ports';
import { withTrainingDB } from '../db';
import { keepSummaries } from '../digests';
import { abortTransaction, storageError } from '../errors';
import { withStorageWrite } from '../write-lock';

/** Create the IndexedDB writer for hand-entered swims. */
export function typedSwimWriter(): TypedSwimWriter {
	return {
		/** Save a typed swim and its summary together, or neither. The load follows with the other analysis. */
		async save(recording) {
			if (
				recording.typed !== true ||
				sportId(recording.sport) !== 'swim' ||
				!recording.id.startsWith(TYPED_SWIM_PREFIX)
			)
				return err('Only a typed swim can be saved here.');
			try {
				return await withStorageWrite(() =>
					withTrainingDB(async (db) => {
						const tx = db.transaction(['analysis.recordings', 'analysis.digests'], 'readwrite');
						/** Write the swim and its summary in this transaction. */
						const write = async () => {
							await tx.objectStore('analysis.recordings').add(recording);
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
