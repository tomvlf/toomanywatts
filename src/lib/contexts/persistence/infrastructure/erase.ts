import { err, ok } from '$lib/shared-kernel/types';
import { snapshotsStore } from '../domain/model';
import type { EraseStore } from '../domain/ports';
import { openTrainingDB, withTrainingDB } from './db';
import { abortTransaction, storageError } from './errors';
import { captureSnapshot } from './snapshot-data';
import { withStorageWrite } from './write-lock';

type Registration = Pick<ServiceWorkerRegistration, 'unregister'>;
type Directory = Pick<FileSystemDirectoryHandle, 'keys' | 'removeEntry'>;
interface BrowserStorage {
	local: () => Pick<Storage, 'clear' | 'length'> | undefined;
	caches: () => Pick<CacheStorage, 'keys' | 'delete'> | undefined;
	workers: () => { getRegistrations(): Promise<readonly Registration[]> } | undefined;
	directory: () => Promise<Directory> | undefined;
	reload: () => void;
}

const browser: BrowserStorage = {
	local: () => globalThis.localStorage,
	caches: () => globalThis.caches,
	workers: () => globalThis.navigator?.serviceWorker,
	directory: () => globalThis.navigator?.storage?.getDirectory?.(),
	reload: () => globalThis.location.reload()
};

async function eraseBrowserStorage(storage: BrowserStorage) {
	const steps = [
		[
			'Local settings',
			async () => {
				const local = storage.local();
				if (!local) throw new Error('Local storage is unavailable.');
				local.clear();
				if (local.length !== 0) throw new Error('Some settings remain.');
			}
		],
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

export function browserEraseStore({
	open = openTrainingDB,
	capture = captureSnapshot,
	storage = browser
} = {}): EraseStore {
	return {
		async eraseAll(at) {
			try {
				return await withStorageWrite(async () => {
					const records = await withTrainingDB(async (db) => {
						const snapshot = await capture(db, at, 'erase');
						const tx = db.transaction([...db.objectStoreNames], 'readwrite');
						const clear = async () => {
							const stores = [...tx.objectStoreNames].map((name) => tx.objectStore(name));
							const initial = await Promise.all(stores.map((store) => store.count()));
							// The checkpoint must not outlive the transaction that clears every store.
							await tx.objectStore(snapshotsStore).add(snapshot);
							await Promise.all(stores.map((store) => store.clear()));
							const after = await Promise.all(stores.map((store) => store.count()));
							if (after.some((count) => count !== 0))
								throw new Error('Some IndexedDB records remain.');
							return initial.reduce((total, count) => total + count, 0);
						};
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
