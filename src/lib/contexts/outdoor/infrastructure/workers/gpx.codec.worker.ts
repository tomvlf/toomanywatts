// SPDX-License-Identifier: Apache-2.0
/**
 * @file The worker that reads route files.
 */

import { parseGpx } from '$lib/formats/gpx';
import { unzipEntries } from '$lib/formats/zip';
import type { RouteDraft as ParsedDraft } from '$lib/formats/gpx';
import { err, type Result } from '$lib/shared-kernel/types';

/** One import request: a GPX text or a Strava-style ZIP archive. */
export type GpxRequest = { xml: string } | { zip: Uint8Array };

/** Decode one archive entry; a zero-byte buffer is corrupt, not an empty route. */
function decodeEntry(bytes: Uint8Array): string {
	return new TextDecoder().decode(bytes);
}

/** Import one request in the codec worker so the main thread never parses XML or inflates ZIPs. */
function importRequest(request: GpxRequest): Result<ParsedDraft> {
	if ('xml' in request) return parseGpx(request.xml);
	const entries = unzipEntries(request.zip);
	if (!entries.ok) return entries;
	const names = [...entries.value.keys()].filter((name) => /\.gpx$/i.test(name));
	if (!names.length) return err('The archive contains no GPX file.');
	if (names.length > 1)
		return err(`The archive contains ${names.length} GPX files; import one activity at a time.`);
	return parseGpx(decodeEntry(entries.value.get(names[0])!));
}

self.onmessage = ({ data }: MessageEvent<GpxRequest>) => self.postMessage(importRequest(data));
