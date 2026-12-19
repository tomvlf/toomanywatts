// SPDX-License-Identifier: Apache-2.0
import { err, type Result } from '$lib/shared-kernel/types';
import { FIT_SPORT_CODES } from '$lib/formats/fit-sports';
import type { FitEncoder } from '../../domain/ports';

type EncoderWorker = Pick<Worker, 'postMessage' | 'terminate'> & {
	onmessage: ((event: MessageEvent<Result<Uint8Array<ArrayBuffer>>>) => void) | null;
	onerror: ((event: ErrorEvent) => void) | null;
};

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
