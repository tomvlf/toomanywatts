import type { ID } from '$lib/shared-kernel/types';
declare module '$lib/shared-kernel/events' {
	interface EventMap {
		/** Manual creation succeeded; consumers can refresh metadata without sharing private bytes. */
		SnapshotCreated: { id: ID };
	}
}
