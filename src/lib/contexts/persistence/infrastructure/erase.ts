// SPDX-License-Identifier: Apache-2.0
/**
 * @file Erases everything the app keeps on this device: the database, the settings, the keys and the
 * offline copy.
 */

import { err, ok } from '$lib/shared-kernel/types';
import type { EraseStore } from '../domain/ports';
import { phoneBackupPlugin } from './gateways/phone-backup-plugin';
import { openTrainingDB, withTrainingDB } from './db';
import { abortTransaction, storageError } from './errors';
import { withStorageWrite } from './write-lock';

/** The part of the browser that keeps the app working offline, which can be removed. */
type Registration = Pick<ServiceWorkerRegistration, 'unregister'>;
/** A private folder of the app. */
type Directory = Pick<FileSystemDirectoryHandle, 'keys' | 'removeEntry'>;
/** Defer browser access until each cleanup step so an unavailable API does not block the rest. */
interface BrowserStorage {
	/** Include settings and credentials that never enter IndexedDB backups. */
	local: () => Pick<Storage, 'clear' | 'length'> | undefined;
	/** What a tab remembers until it closes: a sign-in under way, answers being filled in. */
	session: () => Pick<Storage, 'clear'> | undefined;
	/** Enumerate origin caches, including any retained offline shell. */
	caches: () => Pick<CacheStorage, 'keys' | 'delete'> | undefined;
	/** Supply the registration list used both before and after removal. */
	workers: () => { getRegistrations(): Promise<readonly Registration[]> } | undefined;
	/** Resolve the private origin root, not a user-selected directory. */
	directory: () => Promise<Directory> | undefined;
	/** The file Android's own backup may copy; undefined outside the Android app. */
	phoneCopy: () => { remove(): Promise<void> } | undefined;
	/** Discard in-memory state after successful cleanup. */
	reload: () => void;
}

/** The real browser. Tests use a stand-in. */
const browser: BrowserStorage = {
	/** Access localStorage lazily because reading the browser property itself can throw. */
	local: () => globalThis.localStorage,
	/** The same for what this tab remembers. */
	session: () => globalThis.sessionStorage,
	/** Open Cache Storage for the current origin rather than targeting one shell version. */
	caches: () => globalThis.caches,
	/** Include inactive registrations, not just the worker controlling this page. */
	workers: () => globalThis.navigator?.serviceWorker,
	/** Leave an unsupported private file system detectable as an incomplete cleanup step. */
	directory: () => globalThis.navigator?.storage?.getDirectory?.(),
	/** Looked up at the erase: the native side is there only in the Android app. */
	phoneCopy: () => phoneBackupPlugin(),
	/**
	 * Re-enter Settings once the storage checks have passed, without the fragment: that is the
	 * open panel, and the rider comes back to the page, not to the field for the typed word.
	 */
	reload: () => {
		const { pathname, search } = globalThis.location;
		globalThis.history.replaceState(globalThis.history.state, '', pathname + search);
		globalThis.location.reload();
	}
};

/**
 * Attempt each non-transactional cleanup even after a previous failure.
 * Recheck each storage surface and return all failures for a partial-erase report.
 */
async function eraseBrowserStorage(storage: BrowserStorage) {
	// Unregister workers before deleting caches to reduce the risk of repopulating the shell.
	const steps = [
		["The copy for Android's backup", async () => storage.phoneCopy()?.remove()],
		[
			'Local settings',
			async () => {
				const local = storage.local();
				if (!local) throw new Error('Local storage is unavailable.');
				local.clear();
				if (local.length !== 0) throw new Error('Some settings remain.');
			}
		],
		['What this tab remembers', async () => storage.session()?.clear()],
		[
			'Service workers',
			async () => {
				const workers = storage.workers();
				if (!workers) throw new Error('Service worker registrations are unavailable.');
				await Promise.all((await workers.getRegistrations()).map((worker) => worker.unregister()));
				if ((await workers.getRegistrations()).length !== 0)
					throw new Error('Some service workers remain registered.');
			}
		],
		[
			'Caches',
			async () => {
				const caches = storage.caches();
				if (!caches) throw new Error('Cache storage is unavailable.');
				await Promise.all((await caches.keys()).map((key) => caches.delete(key)));
				if ((await caches.keys()).length !== 0) throw new Error('Some caches remain.');
			}
		],
		[
			'Origin private files',
			async () => {
				const root = await storage.directory();
				if (!root) throw new Error('The origin private file system is unavailable.');
				// Finish enumerating before mutating the directory behind the iterator.
				const entries: string[] = [];
				for await (const name of root.keys()) entries.push(name);
				await Promise.all(entries.map((name) => root.removeEntry(name, { recursive: true })));
				if (!(await root.keys().next()).done) throw new Error('Some private files remain.');
			}
		]
	] as const;
	const failures: string[] = [];
	for (const [name, clear] of steps) {
		try {
			await clear();
		} catch (error) {
			failures.push(
				`${name}: ${error instanceof Error ? error.message : 'Cleanup did not complete.'}`
			);
		}
	}
	return failures;
}

/** Bind the confirmed erase action to the shared database and the rest of this origin. */
export function browserEraseStore({ open = openTrainingDB, storage = browser } = {}): EraseStore {
	return {
		/**
		 * Verify and commit the database wipe before attempting browser cleanup.
		 * Later failures cannot roll back that commit; keep Settings open to report them. No
		 * recovery copy is made: it could not outlive the erase, and failing to build one must
		 * never stop the rider from erasing their data.
		 */
		async eraseAll() {
			try {
				return await withStorageWrite(async () => {
					const records = await withTrainingDB(async (db) => {
						const tx = db.transaction([...db.objectStoreNames], 'readwrite');
						/** Count original rows across all stores and reject any incomplete wipe. */
						const clear = async () => {
							const stores = [...tx.objectStoreNames].map((name) => tx.objectStore(name));
							const initial = await Promise.all(stores.map((store) => store.count()));
							await Promise.all(stores.map((store) => store.clear()));
							const after = await Promise.all(stores.map((store) => store.count()));
							if (after.some((count) => count !== 0))
								throw new Error('Some IndexedDB records remain.');
							return initial.reduce((total, count) => total + count, 0);
						};
						// A failed count check is application-level, so explicitly abort outstanding writes.
						const [count] = await Promise.all([
							clear().catch((error: unknown) => {
								abortTransaction(tx);
								throw error;
							}),
							tx.done
						]);
						return count;
					}, open);
					const remaining = await eraseBrowserStorage(storage);
					if (remaining.length > 0) {
						return err(`IndexedDB was cleared, but erase is incomplete. ${remaining.join(' ')}`);
					}
					try {
						storage.reload();
					} catch (error) {
						return storageError('Local data was erased, but reloading Settings', error);
					}
					return ok({ records });
				});
			} catch (error) {
				return storageError('Erasing IndexedDB', error);
			}
		}
	};
}
