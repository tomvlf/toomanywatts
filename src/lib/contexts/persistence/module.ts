// SPDX-License-Identifier: Apache-2.0
/**
 * @file Puts storage together and hands its actions to the Settings page.
 */

import type { EventBus } from '$lib/shared-kernel/events';
import { CreateSnapshot } from './application/use-cases/CreateSnapshot';
import { DeleteSnapshot } from './application/use-cases/DeleteSnapshot';
import { EnsurePersistentStorage } from './application/use-cases/EnsurePersistentStorage';
import { EraseAllData } from './application/use-cases/EraseAllData';
import { ExportBackup } from './application/use-cases/ExportBackup';
import { GetStorageQuota } from './application/use-cases/GetStorageQuota';
import { ImportBackup } from './application/use-cases/ImportBackup';
import { ListSnapshots } from './application/use-cases/ListSnapshots';
import { RestoreSnapshot } from './application/use-cases/RestoreSnapshot';
import { browserBackupStore } from './infrastructure/backup';
import { browserEraseStore } from './infrastructure/erase';
import { browserStorageQuota } from './infrastructure/quota';
import { localPersistRequestLog } from './infrastructure/repositories/persist-request.local';
import { browserSnapshotStore } from './infrastructure/snapshots';

export { register } from './infrastructure/module';
export { planRepository, recordingRepository } from './infrastructure/repositories/training';

/** The one request of this start of the app. */
let launchRequest: ReturnType<ReturnType<typeof EnsurePersistentStorage>> | undefined;
/** Ask for persistent storage once per app launch; later callers share that one attempt. */
export const ensurePersistentStorage = () =>
	(launchRequest ??= EnsurePersistentStorage(browserStorageQuota(), localPersistRequestLog(), {
		now: Date.now
	})());
/** Give Settings a quota query that waits for the launch request, so it never shows a stale state. */
export const storageQuota = () => {
	const get = GetStorageQuota(browserStorageQuota(), localPersistRequestLog(), { now: Date.now });
	return async (requestPersistence = false) => {
		if (!requestPersistence) await ensurePersistentStorage();
		return get(requestPersistence);
	};
};
/** Bind the local file exporter without opening a picker until the user clicks. */
export const exportBackup = () => ExportBackup(browserBackupStore(), { now: Date.now });
/** Bind file restore to the browser clock for dating the pre-restore checkpoint. */
export const importBackup = (bus: EventBus) =>
	ImportBackup(browserBackupStore(), { now: Date.now }, bus);
/** Publish successful manual snapshots on the application's shared bus. */
export const createSnapshot = (bus: EventBus) =>
	CreateSnapshot(browserSnapshotStore(), { now: Date.now }, bus);
/** Supply Settings with a fresh view of retained checkpoint metadata on each call. */
export const listSnapshots = () => ListSnapshots(browserSnapshotStore());
/** Bind deletion of an individual local copy, independent of the live training records. */
export const deleteSnapshot = () => DeleteSnapshot(browserSnapshotStore());
/** Wire confirmed, on-device recovery without invoking the file picker. */
export const restoreSnapshot = (bus: EventBus) =>
	RestoreSnapshot(browserSnapshotStore(), { now: Date.now }, bus);
/** Connect the confirmation gate to origin-wide cleanup and the final browser reload. */
export const eraseAllData = () => EraseAllData(browserEraseStore());
