import type { Result } from '$lib/shared-kernel/types';
import type { CodecOperation, CodecOutputs, CodecRequest } from '../domain/backup-codec';

export function runCodec<K extends CodecOperation>(
	request: CodecRequest<K>
): Promise<CodecOutputs[K]>;
export function runCodec(request: CodecRequest): Promise<CodecOutputs[CodecOperation]> {
	return new Promise((resolve, reject) => {
		const worker = new Worker(new URL('./workers/backup.codec.worker.ts', import.meta.url), {
			type: 'module'
		});
		worker.onmessage = ({ data }: MessageEvent<Result<CodecOutputs[CodecOperation]>>) => {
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
