// SPDX-License-Identifier: Apache-2.0
import type { IDBPDatabase, IDBPTransaction, StoreNames } from 'idb';
import type { Schema } from '../infrastructure/db';

export const version = 20;
/** Clears only derived climbs, segments and terrain jobs; the queue rebuilds them. */
export const derivedOnly = true;

/**
 * Rebuild the segment ledger. Until December 2026, point-to-path distance under-measured
 * north-south offsets by cos(latitude), so matching was looser than 30 m and stored
 * segments may hold rides of parallel roads up to ~48 m away (at 51°N). A terrain rerun
 * only adds rides, so the ledger cannot be corrected in place: clear it and drop every
 * terrain job (IDs `terrain:<trackId>`). The next reconciliation queues each track again
 * and the queue reruns them in track start order, as a fresh analysis would. Climbs are
 * replaced per track by those reruns; performance jobs are untouched. Nothing is read
 * here, so the upgrade stays cheap however long the history is.
 */
export async function migrate(
	_db: IDBPDatabase<Schema>,
	tx: IDBPTransaction<Schema, StoreNames<Schema>[], 'versionchange'>
) {
	await tx.objectStore('analysis.segments').clear();
	// ';' follows ':' in code-unit order, so this range is exactly the `terrain:` prefix.
	await tx
		.objectStore('analysis.jobs')
		.delete(IDBKeyRange.bound('terrain:', 'terrain;', false, true));
}
