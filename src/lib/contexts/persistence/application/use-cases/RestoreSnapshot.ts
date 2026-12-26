// SPDX-License-Identifier: Apache-2.0
/**
 * @file Puts a recovery copy back, but only after the athlete typed the word that confirms it.
 */

import type { EventBus } from '$lib/shared-kernel/events';
import { err } from '$lib/shared-kernel/types';
import { restoreToken } from '../../domain/confirmation';
import type { Clock, SnapshotStore } from '../../domain/ports';

/**
 * Gate recovery by ID on typed confirmation and date the copy of the data it replaces.
 * Only a committed restore is announced.
 */
export function RestoreSnapshot(store: SnapshotStore, clock: Clock, bus: EventBus) {
	return async (id: string, confirmation: string) => {
		if (confirmation !== restoreToken) return err(`Type ${restoreToken} to restore a snapshot.`);
		const result = await store.restore(id, new Date(clock.now()).toISOString());
		if (result.ok) bus.emit('TrainingDataRestored', { records: result.value.records });
		return result;
	};
}
