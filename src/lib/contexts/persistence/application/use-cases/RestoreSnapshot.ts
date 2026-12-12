// SPDX-License-Identifier: Apache-2.0
import { err } from '$lib/shared-kernel/types';
import { restoreToken } from '../../domain/confirmation';
import type { Clock, SnapshotStore } from '../../domain/ports';

/** Gate recovery by ID on typed confirmation and date the copy of the data it replaces. */
export function RestoreSnapshot(store: SnapshotStore, clock: Clock) {
	return async (id: string, confirmation: string) => {
		if (confirmation !== restoreToken) return err(`Type ${restoreToken} to restore a snapshot.`);
		return store.restore(id, new Date(clock.now()).toISOString());
	};
}
