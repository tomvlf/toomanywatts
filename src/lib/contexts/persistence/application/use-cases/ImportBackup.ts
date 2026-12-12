import { err } from '$lib/shared-kernel/types';
import { restoreToken } from '../../domain/confirmation';
import type { BackupStore, Clock } from '../../domain/ports';

export function ImportBackup(store: BackupStore, clock: Clock) {
	return async (confirmation: string) => {
		if (confirmation !== restoreToken) return err(`Type ${restoreToken} to restore a backup.`);
		return store.importBackup(new Date(clock.now()).toISOString());
	};
}
