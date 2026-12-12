// SPDX-License-Identifier: Apache-2.0
import type { EventBus } from '$lib/shared-kernel/events';
import { CreateSnapshot } from './application/use-cases/CreateSnapshot';
import { DeleteSnapshot } from './application/use-cases/DeleteSnapshot';
import { EraseAllData } from './application/use-cases/EraseAllData';
import { ExportBackup } from './application/use-cases/ExportBackup';
import { GetStorageQuota } from './application/use-cases/GetStorageQuota';
import { ImportBackup } from './application/use-cases/ImportBackup';
import { ListSnapshots } from './application/use-cases/ListSnapshots';
import { RestoreSnapshot } from './application/use-cases/RestoreSnapshot';
import { browserBackupStore } from './infrastructure/backup';
import { browserEraseStore } from './infrastructure/erase';
import { browserStorageQuota } from './infrastructure/quota';
import { browserSnapshotStore } from './infrastructure/snapshots';

export { register } from './infrastructure/module';
export {
	conversationRepository,
	planRepository,
	recordingRepository,
	routeRepository,
	trackRepository
} from './infrastructure/repositories/training';

/** Give Settings a quota query that requests persistence only on explicit opt-in. */
export const storageQuota = () => GetStorageQuota(browserStorageQuota());
/** Bind the local file exporter without opening a picker until the user clicks. */
export const exportBackup = () => ExportBackup(browserBackupStore(), { now: Date.now });
/** Bind file restore to the browser clock for dating the pre-restore checkpoint. */
export const importBackup = () => ImportBackup(browserBackupStore(), { now: Date.now });
/** Publish successful manual snapshots on the application's shared bus. */
export const createSnapshot = (bus: EventBus) =>
	CreateSnapshot(browserSnapshotStore(), { now: Date.now }, bus);
/** Supply Settings with a fresh view of retained checkpoint metadata on each call. */
export const listSnapshots = () => ListSnapshots(browserSnapshotStore());
/** Bind deletion of an individual local copy, independent of the live training records. */
export const deleteSnapshot = () => DeleteSnapshot(browserSnapshotStore());
/** Wire confirmed, on-device recovery without invoking the file picker. */
export const restoreSnapshot = () => RestoreSnapshot(browserSnapshotStore(), { now: Date.now });
/** Connect the confirmation gate to origin-wide cleanup and the final browser reload. */
export const eraseAllData = () => EraseAllData(browserEraseStore(), { now: Date.now });
