// SPDX-License-Identifier: Apache-2.0
import type { IDBPDatabase } from 'idb';
import type { Schema } from '../infrastructure/database';
/**
 * Conversations with the AI advisor, kept on this device only.
 * Part of the v8 baseline: it declares no version, like the other first migrations.
 */
export function migrate(db: IDBPDatabase<Schema>) {
	db.createObjectStore('ai-chat.conversations', { keyPath: 'id' });
}
