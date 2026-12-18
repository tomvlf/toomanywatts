// SPDX-License-Identifier: Apache-2.0
import type { IDBPDatabase } from 'idb';
import type { Schema } from '../infrastructure/db';

export const version = 24;
/** Only a new empty store: no existing row changes, so no recovery checkpoint is needed. */
export const additive = true;

/**
 * Add the recovery store for rides that are still recording: slices keyed
 * `${sessionId}/${seq}`, so one key range reads or drops a ride. It holds nothing until a
 * ride runs, and stays out of backups and recovery snapshots.
 */
export function migrate(db: IDBPDatabase<Schema>) {
	db.createObjectStore('riding.checkpoints', { keyPath: 'id' });
}
