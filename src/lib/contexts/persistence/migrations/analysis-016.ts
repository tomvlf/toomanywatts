// SPDX-License-Identifier: Apache-2.0
import type { IDBPDatabase, IDBPTransaction, StoreNames } from 'idb';
import type { Schema } from '../infrastructure/db';

export const version = 33;
/** Clears only derived climbs, segments and terrain jobs; the queue rebuilds them. */
export const derivedOnly = true;

/**
 * Detect and group climbs again. Until late December 2026 a GPS dropout cut a climb in
 * two, a hill inside a long false flat was dropped, a hill just under a floor on one ride
 * lost that ascent, and one hill trimmed differently on two rides was listed twice. Clear
 * the climbs, the segment ledger (a rerun would register the same spans again beside it,
 * see analysis-008) and every terrain job; the next reconciliation queues each track again
 * in start order. Tracks, named passes and the athlete's own climb names stay.
 */
export async function migrate(
	_db: IDBPDatabase<Schema>,
	tx: IDBPTransaction<Schema, StoreNames<Schema>[], 'versionchange'>
) {
	await tx.objectStore('analysis.climbs').clear();
	await tx.objectStore('analysis.segments').clear();
	// ';' follows ':' in code-unit order, so this range is exactly the `terrain:` prefix.
	await tx
		.objectStore('analysis.jobs')
		.delete(IDBKeyRange.bound('terrain:', 'terrain;', false, true));
}
