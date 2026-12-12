// SPDX-License-Identifier: Apache-2.0
import { err } from '$lib/shared-kernel/types';
import { restoreToken } from '../../domain/confirmation';
import type { BackupStore, Clock } from '../../domain/ports';

/**
 * Check the exact token before opening the file picker. Pass the local restore
 * time to the store so the checkpoint is dated independently of the chosen file.
 */
export function ImportBackup(store: BackupStore, clock: Clock) {
	return async (confirmation: string) => {
		if (confirmation !== restoreToken) return err(`Type ${restoreToken} to restore a backup.`);
		return store.importBackup(new Date(clock.now()).toISOString());
	};
}
