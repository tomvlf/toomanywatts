// SPDX-License-Identifier: Apache-2.0
/**
 * @file Saves a backup file and reads one back.
 */

import { fileOpen, fileSave } from 'browser-fs-access';
import type { IDBPObjectStore, StoreNames } from 'idb';
import { err, ok } from '$lib/shared-kernel/types';
import type { BackupEncoder, EncodedBackup, OpenBackupEncoder } from '../domain/backup-codec';
import {
	aggregateStores,
	backupFileLimit,
	backupStores,
	localOnlyStores,
	migrationsStore,
	snapshotsStore,
	type RestoreSource
} from '../domain/model';
import type { BackupStore, Replacing } from '../domain/ports';
import { openTrainingDB, withTrainingDB, type Schema } from './db';
import { storageError } from './errors';
import { backupEncoderInWorker, restoreInWorker } from './codec';
import { addStoreRows, captureSnapshot, encodeRows } from './snapshot-data';
import { replaceTrainingData } from './restore';
import { withStorageWrite } from './write-lock';

/** A way to save a file: the handle or name of what was saved, or null for a started download. */
export type FileSave = (
	content: Response,
	options: { fileName: string; extensions: string[] }
) => Promise<unknown>;

/** Snapshot bytes one export may embed; older recovery copies stay on the device only. */
export const EXPORT_SNAPSHOT_BYTES = 256 * 1024 * 1024;

/**
 * Add the newest recovery copies that fit the export budget, so a large history can still be
 * exported instead of blowing the file's own size cap. The file always holds all current data,
 * also when not even the newest copy fits. Reads one copy at a time and stops at the first that
 * does not fit.
 */
export async function addExportSnapshots(
	store: Pick<IDBPObjectStore<Schema, StoreNames<Schema>[], typeof snapshotsStore>, 'index'>,
	encoder: Pick<BackupEncoder, 'add'>,
	budget = EXPORT_SNAPSHOT_BYTES
): Promise<void> {
	encoder.add(snapshotsStore, []);
	let bytes = 0;
	for (
		let cursor = await store.index('at').openCursor(null, 'prev');
		cursor;
		cursor = await cursor.continue()
	) {
		const row = cursor.value;
		if (bytes + row.bytes.length > budget) return;
		bytes += row.bytes.length;
		encoder.add(snapshotsStore, [row]);
	}
}

/**
 * Write live rows, recovery copies and migration metadata of one consistent transaction to a
 * backup file; `snapshotBytes` 0 leaves the recovery copies out. Refuse an unrecognized store rather than silently exporting an incomplete
 * database.
 */
export async function writeBackup(
	exportedAt: string,
	open = openTrainingDB,
	openEncoder: OpenBackupEncoder = backupEncoderInWorker,
	snapshotBytes = EXPORT_SNAPSHOT_BYTES
): Promise<EncodedBackup> {
	return withTrainingDB(async (db) => {
		const known = new Set<string>([...backupStores, ...localOnlyStores]);
		const unexpected = [...db.objectStoreNames].find((name) => !known.has(name));
		if (unexpected) throw new Error(`Backup does not support the local store ${unexpected}.`);
		return encodeRows(openEncoder, exportedAt, async (encoder) => {
			const tx = db.transaction(backupStores);
			for (const name of aggregateStores) await addStoreRows(tx.objectStore(name), name, encoder);
			await addExportSnapshots(tx.objectStore(snapshotsStore), encoder, snapshotBytes);
			encoder.add(migrationsStore, await tx.objectStore(migrationsStore).getAll());
			await tx.done;
		});
	}, open);
}

/**
 * Connect Settings' file actions to IndexedDB and the codec worker. Injected
 * picker and codec functions let tests exercise cancellation and rejected input.
 */
export function browserBackupStore({
	open = openTrainingDB,
	/** Move serialization, checksumming and compression off the UI thread. */
	openEncoder = backupEncoderInWorker,
	save = fileSave,
	/** Offer gzip files in the picker; the worker still checks the actual content. */
	choose = () => fileOpen({ extensions: ['.gz'], mimeTypes: ['application/gzip'] }),
	/** Resolve only after validation of the file and its embedded recovery copies. */
	decode = (input) => restoreInWorker({ operation: 'decode', input }),
	capture = captureSnapshot,
	replacing = (replace) => replace()
}: {
	/** Opens the database. */
	open?: typeof openTrainingDB;
	/** Separate backup serialization from file I/O so a codec failure cannot trigger a download. */
	openEncoder?: OpenBackupEncoder;
	/** Hand the encoded response to the browser's save flow, which the user may cancel. */
	save?: FileSave;
	/** Select the user's local file before reading any restore data. */
	choose?: () => Promise<File>;
	/** Validate the whole file before its rows can reach the database replacement step. */
	decode?: (file: Blob) => Promise<RestoreSource>;
	/** Makes the recovery copy of the data that is about to be replaced. */
	capture?: typeof captureSnapshot;
	/** Runs the replacement while no import is busy; takes its turn before the storage lock. */
	replacing?: Replacing;
} = {}): BackupStore {
	return {
		/** Start saving from the click handler and distinguish file handles from download fallback. */
		async exportBackup(exportedAt) {
			try {
				// Share one encoding between the response body and the size/count receipt.
				const encoded = writeBackup(exportedAt, open, openEncoder);
				const content = new Response(
					new ReadableStream<Uint8Array<ArrayBuffer>>({
						/** Let the picker receive a Response now and its single gzip chunk when ready. */
						async start(controller) {
							controller.enqueue((await encoded).bytes);
							controller.close();
						}
					}),
					{ headers: { 'content-type': 'application/gzip' } }
				);
				// The picker must be opened while the click's user activation is still available.
				const [handle, data] = await Promise.all([
					save(content, {
						fileName: `tmw-${exportedAt.replace(/[:.]/g, '-')}.json.gz`,
						extensions: ['.gz']
					}),
					encoded
				]);
				return ok({
					records: data.records,
					bytes: data.bytes.byteLength,
					savedToFile: handle !== null
				});
			} catch (error) {
				if (error instanceof DOMException && error.name === 'AbortError')
					return err('Backup export was cancelled.');
				return storageError('Backup export', error);
			}
		},
		/**
		 * Select and verify a backup before taking the write lock. Only then capture
		 * current local data and replace the live stores and retained snapshot history.
		 */
		async importBackup(at) {
			let file: File;
			try {
				file = await choose();
			} catch (error) {
				if (error instanceof DOMException && error.name === 'AbortError')
					return err('Backup import was cancelled.');
				return storageError('Selecting a backup file', error);
			}
			try {
				// The worker independently caps the decompressed bytes.
				if (file.size > backupFileLimit) return err('Backup file exceeds the 1 GiB size limit.');
				const source = await decode(file);
				try {
					return await replacing(() =>
						withStorageWrite(() =>
							withTrainingDB(async (db) => {
								const checkpoint = await capture(db, at, 'restore');
								return ok(await replaceTrainingData(db, source, checkpoint, true));
							}, open)
						)
					);
				} finally {
					source.close();
				}
			} catch (error) {
				return storageError('Backup import', error);
			}
		}
	};
}
