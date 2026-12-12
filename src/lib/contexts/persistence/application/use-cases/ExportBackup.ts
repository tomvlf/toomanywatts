import type { BackupStore, Clock } from '../../domain/ports';

export function ExportBackup(store: BackupStore, clock: Clock) {
	return () => store.exportBackup(new Date(clock.now()).toISOString());
}
