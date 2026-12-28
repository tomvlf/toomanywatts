// SPDX-License-Identifier: Apache-2.0
/**
 * @file Loads the files for the climbs page. They come from the app's own website and hold no data of the
 * athlete.
 */

import { err, type Result } from '$lib/shared-kernel/types';
import type { AtlasGround, CatalogClimb, ClimbAtlasPort } from '../../domain/terrain/atlas';
import { forgetOlderClimbFiles } from './climb-files';
import { keptWorker, type WorkerLike } from '../kept-worker';
import type { AtlasMessage } from '../workers/climb-atlas.codec.worker';

/** A download may take this long, in milliseconds. */
const REQUEST_TIMEOUT_MS = 60_000;
/** Both files are read once per visit; then the worker's memory is free. */
const ATLAS_IDLE_MS = 5_000;

/** Downloads a file. */
const fetchStatic = (url: string) =>
	fetch(url, { redirect: 'error', signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) });
/** Starts the background worker. */
const spawnAtlasWorker = (): WorkerLike =>
	new Worker(new URL('../workers/climb-atlas.codec.worker.ts', import.meta.url), {
		type: 'module'
	});

/**
 * The climbs page's two static files, named by the catalog's manifest, unpacked and prepared in
 * a worker. A successful read is kept for as long as the app runs; a failure is tried again.
 */
export function httpClimbAtlas(
	fetchFile: (url: string) => Promise<Response> = fetchStatic,
	spawn: () => WorkerLike = spawnAtlasWorker,
	base = '/climbs/'
): ClimbAtlasPort {
	const worker = keptWorker<readonly CatalogClimb[] | AtlasGround>({
		spawn,
		idleMs: ATLAS_IDLE_MS,
		failure: 'The climbs could not be prepared.',
		name: 'climb worker'
	});

	/** Fetches one file; an error page counts as a failure. */
	async function get(url: string): Promise<Response> {
		let response = await fetchFile(url);
		// The Android build packs .json.gz assets decompressed under the .json name (AGP
		// mergeAssets); the worker's unpack accepts plain JSON as well as gzip.
		if (response.status === 404 && url.endsWith('.json.gz'))
			response = await fetchFile(url.replace(/\.json\.gz$/, '.json'));
		if (!response.ok) throw Error(`HTTP ${response.status}`);
		return response;
	}
	/** Reads the list of files, then the newest file of the asked kind. */
	async function read<T extends readonly CatalogClimb[] | AtlasGround>(
		kind: 'map' | 'ground'
	): Promise<Result<T>> {
		try {
			const manifest: unknown = await (await get(`${base}manifest.json`)).json();
			const file = (manifest as Record<string, unknown> | null)?.[kind];
			if (typeof file !== 'string' || !/^(map|ground)-[0-9a-f]{8}\.json\.gz$/.test(file))
				return err('The climb catalog names no map.');
			const bytes = await (await get(base + file)).arrayBuffer();
			const started = worker.ensure();
			if (!started.ok) return started;
			const message: AtlasMessage = { kind: kind === 'map' ? 'climbs' : 'ground', bytes };
			const answer = await worker.ask(message, [bytes]);
			if (answer.ok) await forgetOlderClimbFiles(file).catch(() => undefined);
			return answer as Result<T>;
		} catch (error) {
			return err(
				`The climb catalog is unavailable (${error instanceof Error ? error.message : String(error)}).`
			);
		}
	}
	/** One read at a time per file, kept once it succeeded. */
	function once<T>(load: () => Promise<Result<T>>): () => Promise<Result<T>> {
		let kept: Promise<Result<T>> | null = null;
		return () =>
			(kept ??= load().then((result) => {
				if (!result.ok) kept = null;
				return result;
			}));
	}
	return {
		climbs: once(() => read<readonly CatalogClimb[]>('map')),
		ground: once(() => read<AtlasGround>('ground'))
	};
}
