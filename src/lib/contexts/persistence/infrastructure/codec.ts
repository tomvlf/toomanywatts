// SPDX-License-Identifier: Apache-2.0
/**
 * @file Talks to the worker that writes and reads backup files.
 */

import type { Result } from '$lib/shared-kernel/types';
import type { CodecRequest, EncodedBackup, OpenBackupEncoder } from '../domain/backup-codec';
import type { RestoreBatch, RestoreSource, Snapshot } from '../domain/model';

/** A question that waits for its answer. */
type Waiting = { resolve: (value: never) => void; reject: (error: Error) => void };

/** One worker for one file. The first failure ends it, and every later question gets that failure. */
function codecWorker() {
	const worker = new Worker(new URL('./workers/backup.codec.worker.ts', import.meta.url), {
		type: 'module'
	});
	let waiting: Waiting | null = null;
	let failure: Error | null = null;
	/** Stops the worker and passes the error on. */
	const fail = (message: string) => {
		worker.terminate();
		failure ??= new Error(message);
		waiting?.reject(failure);
		waiting = null;
	};
	/** Unwrap the worker's Result into the promise contract used by browser stores. */
	worker.onmessage = ({ data }: MessageEvent<Result<never>>) => {
		if (!data.ok) return fail(data.error);
		waiting?.resolve(data.value);
		waiting = null;
	};
	/** Surface startup and uncaught worker errors through the same caller-facing path. */
	worker.onerror = (event) => {
		event.preventDefault();
		fail(event.message || 'The backup worker could not start.');
	};
	/** Fail rather than leaving Settings busy if the browser cannot deserialize the reply. */
	worker.onmessageerror = () => fail('The backup worker returned an unreadable result.');
	/** Sends a message to the worker. */
	const post = (request: CodecRequest, transfer: Transferable[] = []) =>
		worker.postMessage(request, transfer);
	return {
		post,
		/** Send a request and wait for its reply; one at a time. */
		ask<T>(request: CodecRequest, transfer: Transferable[] = []): Promise<T> {
			return new Promise<T>((resolve, reject) => {
				if (failure) return reject(failure);
				waiting = { resolve, reject };
				post(request, transfer);
			});
		},
		stop: () => worker.terminate()
	};
}

/**
 * Verify a file or a recovery copy off the UI thread, then hand over its rows on request. A
 * file is read by the worker itself; a copy's bytes move there without being copied.
 */
export async function restoreInWorker(
	request: CodecRequest<'decode' | 'verifySnapshot'>
): Promise<RestoreSource> {
	const worker = codecWorker();
	try {
		const transfer = request.operation === 'decode' ? [] : [request.input.bytes.buffer];
		const found = await worker.ask<Pick<RestoreSource, 'counts' | 'snapshots'>>(request, transfer);
		return {
			...found,
			next: () => worker.ask<RestoreBatch | null>({ operation: 'next', input: null }),
			close: worker.stop
		};
	} catch (error) {
		worker.stop();
		throw error;
	}
}

/** Write a backup file in a worker, off the UI thread, while its rows are being read. */
export const backupEncoderInWorker: OpenBackupEncoder = (exportedAt) => {
	const worker = codecWorker();
	worker.post({ operation: 'open', input: exportedAt });
	return {
		/** Adds rows of one kind to the backup. */
		add(store, rows) {
			// Recovery copies are large and only read for this file: hand their bytes over.
			const transfer =
				store === 'persistence.snapshots'
					? (rows as readonly Snapshot[]).map(({ bytes }) => bytes.buffer)
					: [];
			worker.post({ operation: 'rows', input: { store, rows } }, transfer);
		},
		/** Closes the backup and gives the finished file. */
		async finish() {
			const encoded = await worker.ask<EncodedBackup>({ operation: 'finish', input: null });
			worker.stop();
			return encoded;
		},
		abort: worker.stop
	};
};
