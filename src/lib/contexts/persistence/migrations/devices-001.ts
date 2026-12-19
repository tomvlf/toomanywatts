// SPDX-License-Identifier: Apache-2.0
import type { IDBPDatabase } from 'idb';
import type { Schema } from '../infrastructure/database';
/**
 * Sensors and trainers remembered on this device, so a ride can reopen them without the
 * browser picker (`ReconnectSavedDevices`).
 * Part of the v8 baseline: it declares no version, like the other first migrations.
 */
export function migrate(db: IDBPDatabase<Schema>) {
	db.createObjectStore('devices.saved', { keyPath: 'id' });
}
