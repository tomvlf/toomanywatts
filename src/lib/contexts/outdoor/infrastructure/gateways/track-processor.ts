// SPDX-License-Identifier: Apache-2.0
/**
 * @file Passes positions to a worker during a ride.
 */

import { err, type Result } from '$lib/shared-kernel/types';
import type { TrackBatch, TrackRequest } from '../../domain/tracking';
import type { TrackProcessor } from '../../domain/ports';

/** Reply shape from the track worker: one result per posted batch. */
type WorkerReply = Result<TrackBatch>;

/**
 * Worker-backed fix processor: the tracker, smoothing, auto-pause and rollups all run off
 * the main thread. Batches are sequential; a transport failure poisons the processor
 * instead of pretending later batches still run.
 */
export function trackProcessor(): TrackProcessor & { terminate(): void } {
	const worker = new Worker(new URL('../workers/track.worker.ts', import.meta.url), {
		type: 'module'
	});
	let failed = false;
	let request = 0;
	const waiting = new Map<number, (result: WorkerReply) => void>();
	worker.onmessage = ({ data }: MessageEvent<{ id: number; result: WorkerReply }>) => {
		waiting.get(data.id)?.(data.result);
		waiting.delete(data.id);
	};
	/** Answer every waiting batch, so nothing waits for a worker that is gone. */
	const fail = (message: string) => {
		failed = true;
		for (const resolve of waiting.values()) resolve(err(message));
		waiting.clear();
	};
	worker.onerror = worker.onmessageerror = () => fail('The GPS worker failed. Stop and retry.');
	return {
		failed: () => failed,
		/** Gives the worker one task and waits for its answer. */
		async process(message: TrackRequest): Promise<WorkerReply> {
			if (failed) return err('The GPS worker failed. Stop and retry.');
			const id = request++;
			return new Promise((resolve) => {
				waiting.set(id, resolve);
				worker.postMessage({ id, payload: message });
			});
		},
		/** Stops the worker. */
		terminate() {
			worker.terminate();
			fail('GPS recording stopped.');
		}
	};
}
