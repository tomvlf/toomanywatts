import { fileOpen, fileSave } from 'browser-fs-access';
import { err, ok } from '$lib/shared-kernel/types';
import type { BackupSource, EncodedBackup } from '../domain/backup-codec';
import {
	aggregateStores,
	backupSizeLimit,
	backupStores,
	migrationsStore,
	snapshotsStore,
	type RestoreData
} from '../domain/model';
import type { BackupStore } from '../domain/ports';
import { openTrainingDB, withTrainingDB } from './db';
import { storageError } from './errors';
import { runCodec } from './codec';
import { captureSnapshot, readAggregateRows } from './snapshot-data';
import { replaceTrainingData } from './restore';
import { withStorageWrite } from './write-lock';

export async function readBackupSource(
	exportedAt: string,
	open = openTrainingDB
): Promise<BackupSource> {
	return withTrainingDB(async (db) => {
		const known = new Set<string>(backupStores);
		const unexpected = [...db.objectStoreNames].find((name) => !known.has(name));
		if (unexpected) throw new Error(`Backup does not support the local store ${unexpected}.`);
		const tx = db.transaction(backupStores);
		const [data, snapshots, migrations] = await Promise.all([
			readAggregateRows(aggregateStores, (name) => tx.objectStore(name).getAll()),
			tx.objectStore(snapshotsStore).getAll(),
			tx.objectStore(migrationsStore).getAll(),
			tx.done
		]);
		return {
			exportedAt,
			stores: {
				...data,
				[snapshotsStore]: snapshots,
				[migrationsStore]: migrations
			}
		};
	}, open);
}

export function browserBackupStore({
	open = openTrainingDB,
	encode = (input) => runCodec({ operation: 'backup', input }),
	save = fileSave,
	choose = () => fileOpen({ extensions: ['.gz'], mimeTypes: ['application/gzip'] }),
	decode = (input) => runCodec({ operation: 'decode', input }),
	capture = captureSnapshot
}: {
	open?: typeof openTrainingDB;
	encode?: (source: BackupSource) => Promise<EncodedBackup>;
	save?: (
		content: Response,
		options: Parameters<typeof fileSave>[1]
	) => ReturnType<typeof fileSave>;
	choose?: () => Promise<File>;
	decode?: (bytes: Uint8Array<ArrayBuffer>) => Promise<RestoreData>;
	capture?: typeof captureSnapshot;
} = {}): BackupStore {
	return {
		async exportBackup(exportedAt) {
			try {
				const encoded = readBackupSource(exportedAt, open).then(encode);
				const content = new Response(
					new ReadableStream<Uint8Array<ArrayBuffer>>({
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
				if (file.size > backupSizeLimit) return err('Backup file exceeds the 64 MiB size limit.');
				const data = await decode(new Uint8Array(await file.arrayBuffer()));
				return await withStorageWrite(() =>
					withTrainingDB(async (db) => {
						const checkpoint = await capture(db, at, 'restore');
						const receipt = await replaceTrainingData(db, data.data, checkpoint, data.snapshots);
						return ok(receipt);
					}, open)
				);
			} catch (error) {
				return storageError('Backup import', error);
			}
		}
	};
}
