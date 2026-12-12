import type { RecordStorePort } from '../../../persistence/domain/ports';
import type { SavedDevice } from '../../domain/model';
import type { DeviceRegistry } from '../../domain/ports';

/** Coalesces saves made in the same tick into one IndexedDB transaction. */
export function deviceRegistry(store: RecordStorePort<SavedDevice>): DeviceRegistry {
	const pending = new Map<string, SavedDevice>();
	let flushing: Promise<void> | undefined;
	function flush() {
		return (flushing ??= Promise.resolve().then(async () => {
			const rows = [...pending.values()];
			pending.clear();
			flushing = undefined;
			if (rows.length) await store.putAll(rows);
		}));
	}
	return {
		async list() {
			await flushing;
			return store.list();
		},
		save(device) {
			pending.set(device.id, device);
			return flush();
		},
		async forget(id) {
			pending.delete(id);
			await flushing;
			await store.remove(id);
		}
	};
}
