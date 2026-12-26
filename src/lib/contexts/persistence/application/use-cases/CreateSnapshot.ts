// SPDX-License-Identifier: Apache-2.0
/**
 * @file Makes a recovery copy on this device when the athlete asks for one.
 */

import type { EventBus } from '$lib/shared-kernel/events';
import type { Clock, SnapshotStore } from '../../domain/ports';

/**
 * Build the manual recovery action. Date the copy when requested and notify
 * subscribers only after the store confirms that the snapshot was saved.
 */
export function CreateSnapshot(store: SnapshotStore, clock: Clock, bus: EventBus) {
	return async () => {
		const result = await store.create(new Date(clock.now()).toISOString(), 'manual');
		if (result.ok) bus.emit('SnapshotCreated', { id: result.value.id });
		return result;
	};
}
