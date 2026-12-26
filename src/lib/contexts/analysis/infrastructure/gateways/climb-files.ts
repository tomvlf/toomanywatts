// SPDX-License-Identifier: Apache-2.0
/**
 * @file Keeps the phone tidy: old climb files are thrown away when a newer one arrives.
 */

/** Where the service worker keeps the climb files (src/service-worker.ts). */
const CACHE = 'tmw-named-climbs-v1';

/**
 * Drop the climb files that `file` replaced. Each is named after what it holds and a digest of
 * its content (`be-0123abcd.json.gz`); packs from older versions had no digest.
 */
export async function forgetOlderClimbFiles(file: string): Promise<void> {
	if (typeof caches === 'undefined') return;
	const kind = file.split(/[-.]/)[0];
	const cache = await caches.open(CACHE);
	for (const request of await cache.keys()) {
		const name = new URL(request.url).pathname.split('/').pop() ?? '';
		if (name !== file && name.split(/[-.]/)[0] === kind) await cache.delete(request);
	}
}
