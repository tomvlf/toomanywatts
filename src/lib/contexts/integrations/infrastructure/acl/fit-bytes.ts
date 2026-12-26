// SPDX-License-Identifier: Apache-2.0
/**
 * @file Unpacks a downloaded activity file.
 */

import { err, ok, type Result } from '$lib/shared-kernel/types';

/** Files larger than this are refused before decompression, like the local import's cap. */
export const MAX_FIT_BYTES = 64 * 1024 * 1024;

/** Whether a file is compressed: such files start with these two bytes. */
const gzipped = (bytes: Uint8Array) => bytes.length > 2 && bytes[0] === 0x1f && bytes[1] === 0x8b;

/**
 * A downloaded activity file as plain FIT bytes. Some replies come gzipped (`.fit.gz`), which
 * the browser's own stream decompressor unpacks; an empty or oversized file is refused.
 */
export async function inflate(
	bytes: Uint8Array<ArrayBuffer>
): Promise<Result<Uint8Array<ArrayBuffer>>> {
	if (!bytes.length) return err('Intervals.icu sent an empty activity file.');
	if (bytes.length > MAX_FIT_BYTES) return err('The activity file is too large to import.');
	if (!gzipped(bytes)) return ok(bytes);
	try {
		const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
		const plain = new Uint8Array(await new Response(stream).arrayBuffer());
		return plain.length > MAX_FIT_BYTES
			? err('The activity file is too large to import.')
			: ok(plain);
	} catch {
		return err('Intervals.icu sent a damaged compressed activity file.');
	}
}
