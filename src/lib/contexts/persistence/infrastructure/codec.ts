// SPDX-License-Identifier: Apache-2.0
import type { Result } from '$lib/shared-kernel/types';
import type { CodecOperation, CodecOutputs, CodecRequest } from '../domain/backup-codec';

/**
 * Run one backup operation in a dedicated worker and infer its reply from the request tag.
 * Decode and verification transfer ownership of the supplied buffers to the worker.
 */
export function runCodec<K extends CodecOperation>(
	request: CodecRequest<K>
): Promise<CodecOutputs[K]>;
/** Terminate the single-use worker on reply or failure and reject codec errors for the adapter. */
export function runCodec(request: CodecRequest): Promise<CodecOutputs[CodecOperation]> {
	return new Promise((resolve, reject) => {
		const worker = new Worker(new URL('./workers/backup.codec.worker.ts', import.meta.url), {
			type: 'module'
		});
		/** Unwrap the worker's Result into the promise contract used by browser stores. */
		worker.onmessage = ({ data }: MessageEvent<Result<CodecOutputs[CodecOperation]>>) => {
			worker.terminate();
			if (data.ok) resolve(data.value);
			else reject(new Error(data.error));
		};
		/** Surface startup and uncaught worker errors through the same caller-facing path. */
		worker.onerror = (event) => {
			event.preventDefault();
			worker.terminate();
			reject(new Error(event.message || 'The backup worker could not start.'));
		};
		/** Fail rather than leaving Settings busy if the browser cannot deserialize the reply. */
		worker.onmessageerror = () => {
			worker.terminate();
			reject(new Error('The backup worker returned an unreadable result.'));
		};
		try {
			// Transfer large binary input without copying; encoding requests use structured cloning.
			const transfer =
				request.operation === 'decode'
					? [request.input.buffer]
					: request.operation === 'verifySnapshot'
						? [request.input.bytes.buffer]
						: [];
			worker.postMessage(request, transfer);
		} catch (error) {
			worker.terminate();
			reject(error);
		}
	});
}
