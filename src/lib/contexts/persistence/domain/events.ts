import type { ID } from '$lib/shared-kernel/types';
declare module '$lib/shared-kernel/events' {
	interface EventMap {
		SnapshotCreated: { id: ID };
	}
}
