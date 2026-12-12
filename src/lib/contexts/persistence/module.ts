import { ExportBackup } from './application/use-cases/ExportBackup';
import { GetStorageQuota } from './application/use-cases/GetStorageQuota';
import { ImportBackup } from './application/use-cases/ImportBackup';
import { browserBackupStore } from './infrastructure/backup';
import { browserStorageQuota } from './infrastructure/quota';
import { browserSnapshotStore } from './infrastructure/snapshots';

export { register } from './infrastructure/module';

export const storageQuota = () => GetStorageQuota(browserStorageQuota());
export const exportBackup = () => ExportBackup(browserBackupStore(), { now: Date.now });
export const importBackup = () => ImportBackup(browserBackupStore(), { now: Date.now });
export const createSnapshot = (bus: EventBus) =>
	CreateSnapshot(browserSnapshotStore(), { now: Date.now }, bus);
export const listSnapshots = () => ListSnapshots(browserSnapshotStore());
export const deleteSnapshot = () => DeleteSnapshot(browserSnapshotStore());
export const restoreSnapshot = () => RestoreSnapshot(browserSnapshotStore(), { now: Date.now });
import type { EventBus } from '$lib/shared-kernel/events';
import { CreateSnapshot } from './application/use-cases/CreateSnapshot';
import { DeleteSnapshot } from './application/use-cases/DeleteSnapshot';
import { ListSnapshots } from './application/use-cases/ListSnapshots';
import { RestoreSnapshot } from './application/use-cases/RestoreSnapshot';
