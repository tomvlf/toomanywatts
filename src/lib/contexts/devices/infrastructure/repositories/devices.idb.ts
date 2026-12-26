// SPDX-License-Identifier: Apache-2.0
/**
 * @file Remembers known devices in the browser's own database.
 */

import type { RecordStorePort } from '../../../persistence/domain/ports';
import type { SavedDevice } from '../../domain/model';
import type { DeviceRegistry } from '../../domain/ports';

/** Coalesces saves made in the same tick into one IndexedDB transaction. */
export function deviceRegistry(store: RecordStorePort<SavedDevice>): DeviceRegistry {
	// Only the latest connection details for each ID belong in the next batch.
	const pending = new Map<string, SavedDevice>();
	let flushing: Promise<void> | undefined;
	/** Share one microtask and its write outcome among callers contributing to this batch. */
	function flush() {
		return (flushing ??= Promise.resolve().then(async () => {
			const rows = [...pending.values()];
			pending.clear();
			// Allow later saves to form their own batch while putAll is in flight.
			flushing = undefined;
			if (rows.length) await store.putAll(rows);
		}));
	}
	return {
		/** Wait for any scheduled batch before querying the store for the Settings list. */
		async list() {
			await flushing;
			return store.list();
		},
		/** Queue an upsert and return the batch promise so write failures reach the caller. */
		save(device) {
			pending.set(device.id, device);
			return flush();
		},
		/** Remove an unflushed save before deleting its persisted counterpart. */
		async forget(id) {
			pending.delete(id);
			await flushing;
			await store.remove(id);
		}
	};
}
