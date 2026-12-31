// SPDX-License-Identifier: Apache-2.0
/**
 * @file The worker that unpacks a bulk FIT archive off the main thread.
 */

import { unzipEntries } from '$lib/formats/zip';
import { ok, type Result } from '$lib/shared-kernel/types';
import type { FitZipEntry } from '../../domain/history';

/**
 * Unpacks one server archive; a broken archive is an honest error, never a partial answer.
 * The entries go back with their bytes transferred, not copied.
 */
self.onmessage = ({ data }: MessageEvent<Uint8Array>) => {
	const result = unzipEntries(data);
	if (!result.ok) {
		self.postMessage(result);
		return;
	}
	const entries: FitZipEntry[] = [...result.value.entries()].map(([name, bytes]) => ({
		name,
		// A fresh buffer per entry: typed as a plain ArrayBuffer and safe to transfer back.
		bytes: new Uint8Array(bytes)
	}));
	const reply: Result<readonly FitZipEntry[]> = ok(entries);
	self.postMessage(reply, { transfer: entries.map((entry) => entry.bytes.buffer) });
};
