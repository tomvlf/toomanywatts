import type { Result } from '$lib/shared-kernel/types';
import type { CodecOperation, CodecOutputs, CodecRequest } from '../domain/backup-codec';

export function runCodec<K extends CodecOperation>(
	request: CodecRequest<K>
): Promise<CodecOutputs[K]> {
	return new Promise((resolve, reject) => {
		const worker = new Worker(new URL('./workers/backup.codec.worker.ts', import.meta.url), {
			type: 'module'
		});
		worker.onmessage = ({ data }: MessageEvent<Result<CodecOutputs[K]>>) => {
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
			worker.postMessage(request);
		} catch (error) {
			worker.terminate();
			reject(error);
		}
	});
}
