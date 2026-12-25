// SPDX-License-Identifier: Apache-2.0
import type { Result } from '$lib/shared-kernel/types';
import type { CodecRequest, EncodedBackup, OpenBackupEncoder } from '../domain/backup-codec';
import type { RestoreData, Snapshot } from '../domain/model';

/** One single-use worker and its one reply; it is terminated on reply, failure or `stop`. */
function codecWorker<T>() {
	const worker = new Worker(new URL('./workers/backup.codec.worker.ts', import.meta.url), {
		type: 'module'
	});
	const reply = new Promise<T>((resolve, reject) => {
		const fail = (message: string) => {
			worker.terminate();
			reject(new Error(message));
		};
		/** Unwrap the worker's Result into the promise contract used by browser stores. */
		worker.onmessage = ({ data }: MessageEvent<Result<T>>) => {
			if (!data.ok) return fail(data.error);
			worker.terminate();
			resolve(data.value);
		};
		/** Surface startup and uncaught worker errors through the same caller-facing path. */
		worker.onerror = (event) => {
			event.preventDefault();
			fail(event.message || 'The backup worker could not start.');
		};
		/** Fail rather than leaving Settings busy if the browser cannot deserialize the reply. */
		worker.onmessageerror = () => fail('The backup worker returned an unreadable result.');
	});
	return {
		reply,
		post: (request: CodecRequest, transfer: Transferable[] = []) =>
			worker.postMessage(request, transfer),
		stop: () => worker.terminate()
	};
}

/**
 * Validate a file or a recovery copy off the UI thread. The worker takes ownership of the
 * supplied buffer, so large binary input is not copied.
 */
export async function runCodec(
	request: CodecRequest<'decode' | 'verifySnapshot'>
): Promise<RestoreData> {
	const worker = codecWorker<RestoreData>();
	try {
		const bytes = request.operation === 'decode' ? request.input : request.input.bytes;
		worker.post(request, [bytes.buffer]);
	} catch (error) {
		worker.stop();
		throw error;
	}
	return worker.reply;
}

/** Write a backup file in a worker, off the UI thread, while its rows are being read. */
export const backupEncoderInWorker: OpenBackupEncoder = (exportedAt) => {
	const worker = codecWorker<EncodedBackup>();
	// A row the worker refuses is reported by `finish`, not as an unhandled rejection before it.
	worker.reply.catch(() => {});
	worker.post({ operation: 'open', input: exportedAt });
	return {
		add(store, rows) {
			// Recovery copies are large and only read for this file: hand their bytes over.
			const transfer =
				store === 'persistence.snapshots'
					? (rows as readonly Snapshot[]).map(({ bytes }) => bytes.buffer)
					: [];
			worker.post({ operation: 'rows', input: { store, rows } }, transfer);
		},
		finish() {
			worker.post({ operation: 'finish', input: null });
			return worker.reply;
		},
		abort: worker.stop
	};
};
