// SPDX-License-Identifier: Apache-2.0
import { err } from '$lib/shared-kernel/types';
import type { AnalyzeRequest, TrackAnalysis } from '../domain/terrain/analyze';
import type { Result } from '$lib/shared-kernel/types';

/**
 * Run one terrain analysis on demand. The adapter owns the worker until it produces a
 * Result or fails; storage and events stay on the calling thread, never the worker's.
 */
export async function terrainInWorker(request: AnalyzeRequest): Promise<Result<TrackAnalysis>> {
	try {
		const worker = new Worker(new URL('./workers/terrain.worker.ts', import.meta.url), {
			type: 'module'
		});
		try {
			return await new Promise<Result<TrackAnalysis>>((resolve) => {
				/** Return detected climbs and validation errors unchanged. */
				worker.onmessage = ({ data }: MessageEvent<Result<TrackAnalysis>>) => resolve(data);
				/** Surface worker failures through the command rather than falling back to the UI thread. */
				worker.onerror = (event) => {
					event.preventDefault();
					resolve(err(event.message || 'The terrain worker failed.'));
				};
				/** An unreadable reply cannot be stored as analysis. */
				worker.onmessageerror = () => resolve(err('The terrain worker returned unreadable data.'));
				worker.postMessage(request);
			});
		} finally {
			worker.terminate();
		}
	} catch (error) {
		return err(`Cannot run the terrain worker: ${String(error)}`);
	}
}
