// SPDX-License-Identifier: Apache-2.0
import type { IDBPDatabase } from 'idb';
import type { Schema } from '../infrastructure/database';
/**
 * Recorded activities (rides and runs), the input for load, form and every analysis.
 * Per-second samples lived here until analysis-007 moved them out.
 * Part of the v8 baseline: it declares no version, like the other first migrations.
 */
export function migrate(db: IDBPDatabase<Schema>) {
	db.createObjectStore('analysis.recordings', { keyPath: 'id' });
}
