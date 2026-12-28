// SPDX-License-Identifier: Apache-2.0
/**
 * @file Fetches the library files that come with the app.
 */

import { err, ok, type Result } from '$lib/shared-kernel/types';
import type { CatalogEntry, LibraryCategory } from '../../domain/model';
import type { WorkoutLibrary } from '../../domain/ports';
import { decodeIndex, decodeLibraryWorkout } from '../acl/workout-library';

/** Fetches a file. Tests use a stand-in. */
type Fetch = (url: string) => Promise<Response>;
/** A file larger than this, 64 MB, is refused. */
const MAX_BYTES = 67_108_864;
/** Same stalled-link timeout and redirect/cache policy as every other outbound call. */
const REQUEST_TIMEOUT_MS = 60_000;

/** Read JSON from a .json.gz file; a server that already decoded the body is also accepted. */
async function readJson(response: Response): Promise<unknown> {
	const bytes = new Uint8Array(await response.arrayBuffer());
	if (bytes.length > MAX_BYTES) throw Error('Workout library file is too large.');
	if (bytes[0] !== 0x1f || bytes[1] !== 0x8b) return JSON.parse(new TextDecoder().decode(bytes));
	const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
	const text = await new Response(stream).text();
	if (text.length > MAX_BYTES * 8) throw Error('Workout library file expands too far.');
	return JSON.parse(text);
}

/**
 * Load the generated library on first use only, keeping it out of the startup bundle.
 * Successful loads are memoized; failures are not, so a later online attempt can recover.
 */
export function httpWorkoutLibrary(
	fetchFile: Fetch = (url) =>
		fetch(url, {
			redirect: 'error',
			cache: 'no-store',
			signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS)
		}),
	base = '/workouts/'
): WorkoutLibrary {
	let index: Promise<Result<readonly CatalogEntry[]>> | null = null;
	const chunks = new Map<LibraryCategory, Promise<Result<Record<string, unknown>>>>();

	/** Fetches one file of the library. */
	async function load(file: string): Promise<Result<unknown>> {
		try {
			let response = await fetchFile(`${base}${file}`);
			// The Android build packs .json.gz assets decompressed under the .json name (AGP
			// mergeAssets), so a missing gzipped file is retried under the plain JSON name.
			if (response.status === 404 && file.endsWith('.json.gz'))
				response = await fetchFile(`${base}${file.replace(/\.json\.gz$/, '.json')}`);
			if (!response.ok) return err(`Workout library returned HTTP ${response.status}.`);
			return ok(await readJson(response));
		} catch (error) {
			return err(
				`Workout library is unavailable (${error instanceof Error ? error.message : String(error)}). Connect once to load it.`
			);
		}
	}
	/** Keeps an answer for next time, but forgets a failure so it is tried again. */
	const remember = <T>(promise: Promise<Result<T>>, forget: () => void) => {
		void promise.then((result) => result.ok || forget());
		return promise;
	};

	const library: WorkoutLibrary = {
		/** The list of all workouts. */
		index() {
			index ??= remember(
				load('index.json.gz').then((json) => (json.ok ? decodeIndex(json.value) : json)),
				() => (index = null)
			);
			return index;
		},
		/** One workout with all its steps. */
		async get(id) {
			const entries = await library.index();
			if (!entries.ok) return entries;
			const entry = entries.value.find((item) => item.id === id);
			if (!entry) return ok(null);
			let chunk = chunks.get(entry.category);
			if (!chunk) {
				chunk = remember(
					load(`${entry.category}.json.gz`).then((json) =>
						!json.ok
							? json
							: typeof json.value === 'object' && json.value !== null && !Array.isArray(json.value)
								? ok(json.value as Record<string, unknown>)
								: err(`Workout library ${entry.category} file is invalid.`)
					),
					() => chunks.delete(entry.category)
				);
				chunks.set(entry.category, chunk);
			}
			const documents = await chunk;
			if (!documents.ok) return documents;
			if (!Object.hasOwn(documents.value, id)) return err(`Workout library file is missing ${id}.`);
			return decodeLibraryWorkout(entry, documents.value[id]);
		}
	};
	return library;
}
