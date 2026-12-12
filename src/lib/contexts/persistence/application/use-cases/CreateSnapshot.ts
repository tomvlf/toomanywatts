import type { EventBus } from '$lib/shared-kernel/events';
import type { Clock, SnapshotStore } from '../../domain/ports';

export function CreateSnapshot(store: SnapshotStore, clock: Clock, bus: EventBus) {
	return async () => {
		const result = await store.create(new Date(clock.now()).toISOString(), 'manual');
		if (result.ok) bus.emit('SnapshotCreated', { id: result.value.id });
		return result;
	};
}
