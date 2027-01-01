// SPDX-License-Identifier: Apache-2.0
/**
 * @file Puts storage together and hands its actions to the Settings page.
 */

import type { EventBus } from '$lib/shared-kernel/events';
import type { ImportLock } from '$lib/shared-kernel/import-lock';
import { CreateSnapshot } from './application/use-cases/CreateSnapshot';
import { DeleteSnapshot } from './application/use-cases/DeleteSnapshot';
import { EnsurePersistentStorage } from './application/use-cases/EnsurePersistentStorage';
import { EraseAllData } from './application/use-cases/EraseAllData';
import { ExportBackup } from './application/use-cases/ExportBackup';
import { GetStorageQuota } from './application/use-cases/GetStorageQuota';
import { ImportBackup } from './application/use-cases/ImportBackup';
import { KeepPhoneBackup, type PhoneBackup } from './application/use-cases/KeepPhoneBackup';
import { ListSnapshots } from './application/use-cases/ListSnapshots';
import { RestoreSnapshot } from './application/use-cases/RestoreSnapshot';
import { browserBackupStore, writeBackup, type FileSave } from './infrastructure/backup';
import { browserEraseStore } from './infrastructure/erase';
import { phoneBackupPlugin } from './infrastructure/gateways/phone-backup-plugin';
import { nativePhoneCopy, readPhoneCopy } from './infrastructure/gateways/phone-copy';
import { browserStorageQuota } from './infrastructure/quota';
import { localPersistRequestLog } from './infrastructure/repositories/persist-request.local';
import { browserSnapshotStore } from './infrastructure/snapshots';
import type { Replacing } from './domain/ports';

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
/**
 * Bind the local file exporter without opening a picker until the user clicks; the Android app gives
 * its own way to save.
 */
export const exportBackup = (save?: FileSave) =>
	ExportBackup(browserBackupStore({ save }), { now: Date.now });
/** Bind file restore to the browser clock for dating the pre-restore checkpoint. */
export const importBackup = (bus: EventBus, replacing: Replacing) =>
	ImportBackup(browserBackupStore({ replacing }), { now: Date.now }, bus);
/**
 * Android's own backup, or undefined where the Android app offers none. The file leaves the
 * recovery copies out, to stay within what Google keeps.
 */
export function phoneBackup(
	bus: EventBus,
	replacing: Replacing,
	riding: () => boolean
): PhoneBackup | undefined {
	const plugin = phoneBackupPlugin();
	if (!plugin) return undefined;
	const clock = { now: Date.now };
	return KeepPhoneBackup({
		copy: nativePhoneCopy(plugin, (at) => writeBackup(at, undefined, undefined, 0)),
		clock,
		riding,
		importCopy: ImportBackup(
			browserBackupStore({ replacing, choose: () => readPhoneCopy(plugin) }),
			clock,
			bus
		)
	});
}
/** Publish successful manual snapshots on the application's shared bus. */
export const createSnapshot = (bus: EventBus) =>
	CreateSnapshot(browserSnapshotStore(), { now: Date.now }, bus);
/** Supply Settings with a fresh view of retained checkpoint metadata on each call. */
export const listSnapshots = () => ListSnapshots(browserSnapshotStore());
/** Bind deletion of an individual local copy, independent of the live training records. */
export const deleteSnapshot = () => DeleteSnapshot(browserSnapshotStore());
/** Wire confirmed, on-device recovery without invoking the file picker. */
export const restoreSnapshot = (bus: EventBus, replacing: Replacing) =>
	RestoreSnapshot(
		browserSnapshotStore(undefined, undefined, undefined, replacing),
		{ now: Date.now },
		bus
	);
/**
 * Connect the confirmation gate to origin-wide cleanup and the final browser reload. A running
 * import is asked to stop first, but never keeps the athlete from erasing.
 */
export const eraseAllData = (lock: ImportLock) => {
	const store = browserEraseStore();
	return EraseAllData({
		eraseAll: async () => (await lock.takeOver(store.eraseAll, 5_000)) ?? store.eraseAll()
	});
};
