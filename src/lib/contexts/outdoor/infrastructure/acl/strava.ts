// SPDX-License-Identifier: Apache-2.0
import { err, ok, type Result } from '$lib/shared-kernel/types';
import type { ImportEntry } from '../../domain/model';
import type { StravaImporter } from '../../domain/ports';
import type { StravaRequest } from '../workers/strava.codec.worker';

/** The codec worker is a one-shot process per import; it terminates after its single reply. */
type CodecWorker = {
	onmessage: ((event: MessageEvent<Result<readonly ImportEntry[]>>) => void) | null;
	onerror: ((event: ErrorEvent) => void) | null;
	onmessageerror: ((event: MessageEvent) => void) | null;
	postMessage(request: StravaRequest): void;
	terminate(): void;
};

const spawnCodecWorker = (): CodecWorker =>
	new Worker(new URL('../workers/strava.codec.worker.ts', import.meta.url), { type: 'module' });

/**
 * Decode one request through the bounded codec worker. The ride's main thread never
 * inflates archives or parses activity files, and failures are honest results.
 */
function importStrava(
	request: StravaRequest,
	spawn: () => CodecWorker = spawnCodecWorker
): Promise<Result<readonly ImportEntry[]>> {
	return new Promise((resolve) => {
		let worker: CodecWorker;
		try {
			worker = spawn();
		} catch (error) {
			resolve(err(`Cannot start the Strava worker: ${String(error)}`));
			return;
		}
		/** Both a reply and a transport failure end this worker's lifetime. */
		const finish = (result: Result<readonly ImportEntry[]>) => {
			worker.terminate();
			resolve(result);
		};
		worker.onmessage = ({ data }: MessageEvent<Result<readonly ImportEntry[]>>) => finish(data);
		worker.onerror = worker.onmessageerror = () => finish(err('The Strava worker failed.'));
		worker.postMessage(request);
	});
}

/** Bind the one-shot decoder to the StravaImporter port for the composition root. */
export function stravaImporter(spawn: () => CodecWorker = spawnCodecWorker): StravaImporter {
	return {
		archive: (bytes) => importStrava({ zip: bytes }, spawn),
		file: async (name, bytes) => {
			const result = await importStrava({ file: { name, bytes } }, spawn);
			if (!result.ok) return result;
			// The single-file path decodes exactly one entry, ok or failed.
			const [entry] = result.value;
			return entry ? ok(entry) : err('The Strava worker returned no activity.');
		}
	};
}
