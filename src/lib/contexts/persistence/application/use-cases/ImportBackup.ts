// SPDX-License-Identifier: Apache-2.0
/**
 * @file Replaces all data with that of a backup file, but only after the athlete typed the word that
 * confirms it.
 */

import type { EventBus } from '$lib/shared-kernel/events';
import { err } from '$lib/shared-kernel/types';
import { restoreToken } from '../../domain/confirmation';
import type { BackupStore, Clock } from '../../domain/ports';

/**
 * Check the exact token before opening the file picker. Pass the local restore
 * time to the store so the checkpoint is dated independently of the chosen file.
 * Only a committed restore is announced.
 */
export function ImportBackup(store: BackupStore, clock: Clock, bus: EventBus) {
	return async (confirmation: string) => {
		if (confirmation !== restoreToken) return err(`Type ${restoreToken} to restore a backup.`);
		const result = await store.importBackup(new Date(clock.now()).toISOString());
		if (result.ok) bus.emit('TrainingDataRestored', { records: result.value.records });
		return result;
	};
}
