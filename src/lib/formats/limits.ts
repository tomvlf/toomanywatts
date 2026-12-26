// SPDX-License-Identifier: Apache-2.0
/**
 * @file How large a file may be. A broken file, or one made to do harm, could otherwise fill the memory
 * of a phone.
 */

import { err, ok, type Result } from '$lib/shared-kernel/types';

/**
 * Size limits every codec enforces, so a hostile or broken file cannot exhaust a phone:
 * input bytes, points, ZIP entries and expansion.
 */
export const FORMAT_LIMITS = Object.freeze({
	inputBytes: 256 * 1024 * 1024,
	points: 5_000_000,
	zipEntries: 8192,
	entryBytes: 256 * 1024 * 1024,
	expandedBytes: 2 * 1024 * 1024 * 1024,
	expansionRatio: 200
});

/** Transport is incremental; consumers must decode the bounded result in a codec worker. */
export async function collectBytes(
	input: ReadableStream<Uint8Array>
): Promise<Result<Uint8Array<ArrayBuffer>>> {
	let reader: ReadableStreamDefaultReader<Uint8Array> | undefined;
	const chunks: Uint8Array[] = [];
	let length = 0;
	try {
		reader = input.getReader();
		for (;;) {
			const { value, done } = await reader.read();
			if (done) break;
			length += value.byteLength;
			if (length > FORMAT_LIMITS.inputBytes) {
				await reader.cancel();
				return err('File exceeds the 256 MiB input limit.');
			}
			chunks.push(value);
		}
		const bytes = new Uint8Array(length);
		let offset = 0;
		for (const chunk of chunks) {
			bytes.set(chunk, offset);
			offset += chunk.length;
		}
		return ok(bytes);
	} catch (error) {
		return err(`File read failed: ${error instanceof Error ? error.message : String(error)}`);
	} finally {
		reader?.releaseLock();
	}
}
