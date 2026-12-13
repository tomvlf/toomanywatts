// SPDX-License-Identifier: Apache-2.0
import { err, type Result } from '$lib/shared-kernel/types';
import type { Performance, PerformanceInput } from '../domain/model';

/**
 * Run one performance analysis off the UI thread. Each call owns its worker until it
 * answers or fails; both the cockpit save and the background queue use this adapter.
 */
export function performanceInWorker(input: PerformanceInput): Promise<Result<Performance>> {
	return new Promise((resolve) => {
		let worker: Worker;
		try {
			worker = new Worker(new URL('./workers/performance.worker.ts', import.meta.url), {
				type: 'module'
			});
		} catch (error) {
			resolve(err(`Cannot start the performance worker: ${String(error)}`));
			return;
		}
		/** Both a response and a worker transport failure end this worker's lifetime. */
		const finish = (result: Result<Performance>) => {
			worker.terminate();
			resolve(result);
		};
		worker.onmessage = ({ data }: MessageEvent<Result<Performance>>) => finish(data);
		worker.onerror = worker.onmessageerror = () => finish(err('The performance worker failed.'));
		worker.postMessage(input);
	});
}
