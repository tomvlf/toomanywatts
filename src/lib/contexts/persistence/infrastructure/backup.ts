import { fileSave } from 'browser-fs-access';
import { err, ok, type Result } from '$lib/shared-kernel/types';
import type { BackupSource, EncodedBackup } from '../domain/backup-codec';
import { aggregateStores, backupStores, migrationsStore, snapshotsStore } from '../domain/model';
import type { BackupStore } from '../domain/ports';
import { openTrainingDB, withTrainingDB } from './db';
import { storageError } from './errors';

export async function readBackupSource(
	exportedAt: string,
	open = openTrainingDB
): Promise<BackupSource> {
	return withTrainingDB(async (db) => {
		const tx = db.transaction(backupStores);
		const [data, snapshots, migrations] = await Promise.all([
			Promise.all(
				aggregateStores.map(async (name) => [name, await tx.objectStore(name).getAll()] as const)
			),
			tx.objectStore(snapshotsStore).getAll(),
			tx.objectStore(migrationsStore).getAll(),
			tx.done
		]);
		return {
			exportedAt,
			stores: {
				...Object.fromEntries(data),
				[snapshotsStore]: snapshots,
				[migrationsStore]: migrations
			}
		};
	}, open);
}

function encodeInWorker(source: BackupSource): Promise<EncodedBackup> {
	return new Promise((resolve, reject) => {
		const worker = new Worker(new URL('./workers/backup.codec.worker.ts', import.meta.url), {
			type: 'module'
		});
		worker.onmessage = ({ data }: MessageEvent<Result<EncodedBackup>>) => {
			worker.terminate();
			if (data.ok) resolve(data.value);
			else reject(new Error(data.error));
		};
		worker.onerror = (event) => {
			event.preventDefault();
			worker.terminate();
			reject(new Error(event.message || 'The backup worker could not start.'));
		};
		worker.onmessageerror = () => {
			worker.terminate();
			reject(new Error('The backup worker returned an unreadable result.'));
		};
		try {
			worker.postMessage(source);
		} catch (error) {
			worker.terminate();
			reject(error);
		}
	});
}

export function browserBackupStore({
	open = openTrainingDB,
	encode = encodeInWorker,
	save = fileSave
}: {
	open?: typeof openTrainingDB;
	encode?: typeof encodeInWorker;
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
