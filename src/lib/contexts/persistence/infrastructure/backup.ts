import { fileSave } from 'browser-fs-access';
import { err, ok } from '$lib/shared-kernel/types';
import type { BackupSource, EncodedBackup } from '../domain/backup-codec';
import { aggregateStores, backupStores, migrationsStore, snapshotsStore } from '../domain/model';
import type { BackupStore } from '../domain/ports';
import { openTrainingDB, withTrainingDB } from './db';
import { storageError } from './errors';
import { runCodec } from './codec';
import { readAggregateRows } from './snapshot-data';

export async function readBackupSource(
	exportedAt: string,
	open = openTrainingDB
): Promise<BackupSource> {
	return withTrainingDB(async (db) => {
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
	save = fileSave
}: {
	open?: typeof openTrainingDB;
	encode?: (source: BackupSource) => Promise<EncodedBackup>;
	save?: (
		content: Response,
		options: Parameters<typeof fileSave>[1]
	) => ReturnType<typeof fileSave>;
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
		}
	};
}
