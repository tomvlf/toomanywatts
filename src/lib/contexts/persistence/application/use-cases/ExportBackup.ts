// SPDX-License-Identifier: Apache-2.0
import type { BackupStore, Clock } from '../../domain/ports';

/** Date each user-initiated export in UTC so its envelope and filename agree. */
export function ExportBackup(store: BackupStore, clock: Clock) {
	return () => store.exportBackup(new Date(clock.now()).toISOString());
}
