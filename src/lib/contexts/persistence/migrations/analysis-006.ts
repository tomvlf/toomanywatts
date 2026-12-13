// SPDX-License-Identifier: Apache-2.0
import type { IDBPDatabase } from 'idb';
import type { Schema } from '../infrastructure/db';

export const version = 17;

/**
 * Background analysis jobs, one per recording and track. The store starts empty: the
 * first reconciliation after upgrade queues every stored recording and track, so
 * existing history is analyzed once without reading samples during the upgrade.
 */
export function migrate(db: IDBPDatabase<Schema>) {
	db.createObjectStore('analysis.jobs', { keyPath: 'id' });
}
