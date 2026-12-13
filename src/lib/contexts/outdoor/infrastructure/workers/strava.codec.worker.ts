// SPDX-License-Identifier: Apache-2.0
import { decodeStravaFile, readStravaZip, type StravaActivityFile } from '$lib/formats/strava';
import { defaultSport, type SportId } from '$lib/shared-kernel/sports';
import type { ImportEntry } from '../../domain/model';
import { importedFromFit, importedFromGpx } from '../../domain/services/imported';
import type { Result } from '$lib/shared-kernel/types';

/** One import request: a bulk export archive or a single activity file. */
export type StravaRequest = { zip: Uint8Array } | { file: { name: string; bytes: Uint8Array } };

/**
 * A single file carries no manifest row, so its own metadata decides the sport and a
 * file without one defaults to ride, like every legacy record.
 */
function fileSport(file: StravaActivityFile): SportId {
	return file.kind === 'fit'
		? (file.activity.sport ?? defaultSport)
		: (file.route.sport ?? defaultSport);
}

/** Normalize one decoded file to a stored-ready activity, or keep the honest failure. */
function normalize(filename: string, sport: SportId, file: StravaActivityFile): ImportEntry {
	if (file.kind === 'fit') return importedFromFit(filename, sport, file.activity);
	return importedFromGpx(filename, sport, file.route);
}

/**
 * Decode one request in the codec worker so the main thread never inflates archives or
 * parses activity files. Manifest facts become skipped entries; missing or corrupt files
 * become failed entries; nothing is dropped silently.
 */
function importRequest(request: StravaRequest): Result<readonly ImportEntry[]> {
	if ('file' in request) {
		const decoded = decodeStravaFile(request.file.name, request.file.bytes);
		return {
			ok: true,
			value: [
				decoded.ok
					? normalize(request.file.name, fileSport(decoded.value), decoded.value)
					: { ok: false, kind: 'failed', filename: request.file.name, reason: decoded.error }
			]
		};
	}
	const archive = readStravaZip(request.zip);
	if (!archive.ok) return archive;
	const entries: ImportEntry[] = [];
	for (const row of archive.value) {
		if (!row.ok) {
			entries.push({ ok: false, kind: row.kind, filename: row.filename, reason: row.reason });
			continue;
		}
		entries.push(normalize(row.filename, row.sport, row.file));
	}
	return { ok: true, value: entries };
}

self.onmessage = ({ data }: MessageEvent<StravaRequest>) => self.postMessage(importRequest(data));
