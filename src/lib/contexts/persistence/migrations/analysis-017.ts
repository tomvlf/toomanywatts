// SPDX-License-Identifier: Apache-2.0
import type { IDBPDatabase, IDBPTransaction, StoreNames } from 'idb';
import type { Schema } from '../infrastructure/db';

export const version = 34;
/** Only a new empty store and an index: no existing row changes, so no checkpoint is needed. */
export const additive = true;

/**
 * What pages list, made while saving instead of while opening: activity summaries per month
 * and the climbs without their paths. Derived from the recordings and climbs and made again
 * when missing, so it stays on this device, outside backups. The index finds unfinished
 * analysis jobs without reading the finished ones.
 */
export function migrate(
	db: IDBPDatabase<Schema>,
	tx: IDBPTransaction<Schema, StoreNames<Schema>[], 'versionchange'>
) {
	db.createObjectStore('analysis.digests', { keyPath: 'id' });
	tx.objectStore('analysis.jobs').createIndex('state', 'state');
}
