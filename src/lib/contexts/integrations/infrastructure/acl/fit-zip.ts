// SPDX-License-Identifier: Apache-2.0
/**
 * @file Matches a bulk FIT archive's entries to activities and unpacks it in a worker,
 * so the screen keeps responding.
 */

import { err, type Result } from '$lib/shared-kernel/types';
import type { FitZipEntry } from '../../domain/history';

/**
 * Matches the entry names of an Intervals.icu FIT archive to the requested activity ids.
 * A generated FIT file is named after its activity — "<id>_<name>.fit", the id first so
 * names stay unique — but the exact form is undocumented, so several shapes are tried.
 * Anything unmatched is left out: the caller fetches those activities one at a time.
 * The result maps entry name to activity id; each id is matched at most once.
 */
export function matchFitFileNames(
	names: readonly string[],
	ids: readonly string[]
): ReadonlyMap<string, string> {
	const wanted = new Set(ids);
	const matched = new Map<string, string>();
	const taken = new Set<string>();
	for (const name of names) {
		const base = name.slice(name.lastIndexOf('/') + 1).replace(/\.fit$/i, '');
		const head = base.split('_')[0];
		let id: string | undefined;
		// The id before the first underscore, with or without the "i" prefix some names carry.
		for (const candidate of [head, head.startsWith('i') ? head.slice(1) : `i${head}`]) {
			if (wanted.has(candidate) && !taken.has(candidate)) {
				id = candidate;
				break;
			}
		}
		// Any other shape that still starts with a requested id.
		if (!id) {
			for (const candidate of wanted) {
				if (taken.has(candidate)) continue;
				if (
					base === candidate ||
					base.startsWith(`${candidate}_`) ||
					base === `i${candidate}` ||
					base.startsWith(`i${candidate}_`)
				) {
					id = candidate;
					break;
				}
			}
		}
		if (id) {
			matched.set(name, id);
			taken.add(id);
		}
	}
	return matched;
}

/** The part of a worker this file uses. */
type ZipWorker = Pick<Worker, 'postMessage' | 'terminate'> & {
	/** Gets the unpacked entries. */
	onmessage: ((event: MessageEvent<Result<readonly FitZipEntry[]>>) => void) | null;
	/** Hears that the worker failed. */
	onerror: ((event: ErrorEvent) => void) | null;
};

/** Archive bytes in, entry names and bytes out, unpacked off the main thread. */
export type FitUnzip = (bytes: Uint8Array) => Promise<Result<readonly FitZipEntry[]>>;

/** Start the worker. */
const spawn = (): ZipWorker =>
	new Worker(new URL('../workers/fit-zip.codec.worker.ts', import.meta.url), { type: 'module' });

/** One short-lived codec worker per archive: bulk downloads are rare, so none is kept warm. */
export const workerFitUnzip = (create: () => ZipWorker = spawn): FitUnzip => (bytes) =>
	new Promise((resolve) => {
		let worker: ZipWorker;
		try {
			worker = create();
		} catch (cause) {
			resolve(err(`The FIT archive worker could not start: ${String(cause)}`));
			return;
		}
		worker.onmessage = ({ data }) => {
			worker.terminate();
			resolve(data);
		};
		worker.onerror = (event) => {
			worker.terminate();
			resolve(err(`The FIT archive worker failed: ${event.message || 'unknown error'}`));
		};
		worker.postMessage(bytes);
	});
