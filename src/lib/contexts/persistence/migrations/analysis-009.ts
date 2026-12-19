// SPDX-License-Identifier: Apache-2.0
import type { IDBPDatabase, IDBPTransaction, StoreNames } from 'idb';
import type { Schema } from '../infrastructure/db';

export const version = 21;
/** Clears only derived climbs, segments and terrain jobs; the queue rebuilds them. */
export const derivedOnly = true;

/**
 * Regroup climbs. Until December 2026 a climb was linked to the recurring segment its
 * ride's GPS span matched, and that span is usually the whole ride, so every climb on a
 * commonly ridden route showed the ride count of that route as its own "times climbed"
 * (and the route's time as its best time). Climbs are now grouped by matching their own
 * paths. Stored rows carry the old link and no group, so clear the climbs, the segment
 * ledger (a rerun would register the same spans again beside it, see analysis-008) and
 * every terrain job (IDs `terrain:<trackId>`). The next reconciliation queues each track
 * again in start order. Performance jobs are untouched; nothing is read here.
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
