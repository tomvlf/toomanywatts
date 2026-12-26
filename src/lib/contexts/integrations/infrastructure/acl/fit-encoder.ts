// SPDX-License-Identifier: Apache-2.0
/**
 * @file Lets a worker make the FIT file, so the screen keeps responding.
 */

import { err, type Result } from '$lib/shared-kernel/types';
import { FIT_SPORT_CODES } from '$lib/formats/fit-sports';
import type { FitEncoder } from '../../domain/ports';

/** The part of a worker this file uses. */
type EncoderWorker = Pick<Worker, 'postMessage' | 'terminate'> & {
	/** Gets the finished file. */
	onmessage: ((event: MessageEvent<Result<Uint8Array<ArrayBuffer>>>) => void) | null;
	/** Hears that the worker failed. */
	onerror: ((event: ErrorEvent) => void) | null;
};

/** Start the worker. */
const spawn = (): EncoderWorker =>
	new Worker(new URL('../workers/fit.codec.worker.ts', import.meta.url), { type: 'module' });

/** One short-lived codec worker per upload: uploads are rare, so none is kept warm. */
export const workerFitEncoder = (create: () => EncoderWorker = spawn): FitEncoder => ({
	sports: Object.keys(FIT_SPORT_CODES),
	encode: (activity) =>
		new Promise((resolve) => {
			let worker: EncoderWorker;
			try {
				worker = create();
			} catch (cause) {
				resolve(err(`The FIT encoder could not start: ${String(cause)}`));
				return;
			}
			worker.onmessage = ({ data }) => {
				worker.terminate();
				resolve(data);
			};
			worker.onerror = (event) => {
				worker.terminate();
				resolve(err(`The FIT encoder failed: ${event.message || 'unknown error'}`));
			};
			worker.postMessage(activity);
		})
});
