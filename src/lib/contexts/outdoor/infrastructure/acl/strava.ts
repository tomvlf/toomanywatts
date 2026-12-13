// SPDX-License-Identifier: Apache-2.0
import { err, ok, type Result } from '$lib/shared-kernel/types';
import type { ImportEntry } from '../../domain/model';
import type { DecodeProgress, ImportBatchSink, StravaImporter } from '../../domain/ports';
import type { StravaAck, StravaReply, StravaRequest } from '../workers/strava.codec.worker';

/**
 * The codec worker is a one-shot process per import: any number of progress messages and
 * batches (each acknowledged), then one final Result after which it terminates.
 */
type CodecWorker = {
	onmessage: ((event: MessageEvent<StravaReply>) => void) | null;
	onerror: ((event: ErrorEvent) => void) | null;
	onmessageerror: ((event: MessageEvent) => void) | null;
	postMessage(message: StravaRequest | StravaAck, transfer?: Transferable[]): void;
	terminate(): void;
};

const spawnCodecWorker = (): CodecWorker =>
	new Worker(new URL('../workers/strava.codec.worker.ts', import.meta.url), { type: 'module' });

/** Move the archive into the worker instead of copying it; the page no longer needs it. */
function transferable(request: StravaRequest): Transferable[] {
	if (!('zip' in request)) return [];
	const { buffer } = request.zip;
	return buffer instanceof ArrayBuffer ? [buffer] : [];
}

/**
 * Decode one request through the bounded codec worker. The ride's main thread never
 * inflates archives or parses activity files, and failures are honest results.
 *
 * Batches go to `onBatch` one at a time. A batch is acknowledged as soon as its storage
 * starts, so the worker decodes the next one meanwhile: at most one batch is being stored
 * and one decoded. The import resolves once the final batch was taken.
 */
function importStrava(
	request: StravaRequest,
	onBatch: ImportBatchSink,
	spawn: () => CodecWorker = spawnCodecWorker,
	onProgress?: (progress: DecodeProgress) => void
): Promise<Result<void>> {
	return new Promise((resolve) => {
		let worker: CodecWorker;
		try {
			worker = spawn();
		} catch (error) {
			resolve(err(`Cannot start the Strava worker: ${String(error)}`));
			return;
		}
		let total = 0;
		let settled = false;
		const settle = (result: Result<void>) => {
			if (settled) return;
			settled = true;
			worker.terminate();
			resolve(result);
		};
		/** Batches are taken strictly in order; the next waits for the previous to be stored. */
		let taking: Promise<void> = Promise.resolve();
		const take = (entries: readonly ImportEntry[], acknowledge: boolean) => {
			taking = taking
				.then(async () => {
					if (settled) return;
					if (acknowledge) worker.postMessage({ next: true });
					if (entries.length) await onBatch(entries, total);
				})
				// A sink that breaks its contract stops the import instead of stalling the worker.
				.catch((error: unknown) =>
					settle(err(`Cannot store the imported activities: ${String(error)}`))
				);
		};
		/** A final reply or a transport failure ends the import once taken batches are stored. */
		const finish = (result: Result<void>) => {
			if (!result.ok) worker.terminate();
			void taking.then(() => settle(result));
		};
		worker.onmessage = ({ data }: MessageEvent<StravaReply>) => {
			if ('progress' in data) {
				total = data.progress.total;
				onProgress?.(data.progress);
			} else if ('batch' in data) {
				total = data.total;
				take(data.batch, true);
			} else if (data.ok) {
				take(data.value, false);
				finish(ok(undefined));
			} else finish(data);
		};
		worker.onerror = worker.onmessageerror = () => finish(err('The Strava worker failed.'));
		worker.postMessage(request, transferable(request));
	});
}

/** Bind the one-shot decoder to the StravaImporter port for the composition root. */
export function stravaImporter(spawn: () => CodecWorker = spawnCodecWorker): StravaImporter {
	return {
		archive: (bytes, onBatch, onProgress) =>
			importStrava({ zip: bytes }, onBatch, spawn, onProgress),
		file: async (name, bytes) => {
			const entries: ImportEntry[] = [];
			const result = await importStrava(
				{ file: { name, bytes } },
				async (batch) => void entries.push(...batch),
				spawn
			);
			if (!result.ok) return result;
			// The single-file path decodes exactly one entry, ok or failed.
			const [entry] = entries;
			return entry ? ok(entry) : err('The Strava worker returned no activity.');
		}
	};
}
