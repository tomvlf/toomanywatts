// SPDX-License-Identifier: Apache-2.0
/**
 * @file Lets a worker read route files, so the screen keeps responding.
 */

import { err, type Result } from '$lib/shared-kernel/types';
import type { RouteDraft } from '../../domain/model';
import type { RouteImporter } from '../../domain/ports';
import type { GpxRequest } from '../workers/gpx.codec.worker';
import type { RouteDraft as ParsedDraft } from '$lib/formats/gpx';

/** The codec worker is a one-shot process per import; it terminates after its single reply. */
type CodecWorker = {
	/** Gets the route. */
	onmessage: ((event: MessageEvent<Result<ParsedDraft>>) => void) | null;
	/** Hears that the worker failed. */
	onerror: ((event: ErrorEvent) => void) | null;
	/** Hears that an answer could not be read. */
	onmessageerror: ((event: MessageEvent) => void) | null;
	/** Hand over the file. */
	postMessage(request: GpxRequest): void;
	/** Stop the worker. */
	terminate(): void;
};

/** Start the worker. */
const spawnCodecWorker = (): CodecWorker =>
	new Worker(new URL('../workers/gpx.codec.worker.ts', import.meta.url), { type: 'module' });

/**
 * Present the parser's honest output through the domain's own draft shape. A route is a
 * path to follow: sensor readings from the file's extensions stay out of it.
 */
function toDraft(parsed: ParsedDraft): RouteDraft {
	return {
		name: parsed.name,
		sport: parsed.sport,
		segments: parsed.segments.map((segment) =>
			segment.map(({ lat, lng, alt, time }) => ({ lat, lng, alt, time }))
		)
	};
}

/**
 * Import one GPX document or Strava ZIP archive through the bounded codec worker. The
 * ride's main thread never parses XML or inflates archives, and failures are honest
 * results, never an empty path.
 */
export function importGpx(
	request: GpxRequest,
	spawn: () => CodecWorker = spawnCodecWorker
): Promise<Result<RouteDraft>> {
	return new Promise((resolve) => {
		let worker: CodecWorker;
		try {
			worker = spawn();
		} catch (error) {
			resolve(err(`Cannot start the GPX worker: ${String(error)}`));
			return;
		}
		/** Both a reply and a transport failure end this worker's lifetime. */
		const finish = (result: Result<RouteDraft>) => {
			worker.terminate();
			resolve(result);
		};
		worker.onmessage = ({ data }: MessageEvent<Result<ParsedDraft>>) =>
			finish(data.ok ? { ok: true, value: toDraft(data.value) } : data);
		worker.onerror = worker.onmessageerror = () => finish(err('The GPX worker failed.'));
		worker.postMessage(request);
	});
}

/** Bind the one-shot import to the RouteImporter port for the composition root. */
export function routeImporter(): RouteImporter {
	return { import: (request) => importGpx(request) };
}
