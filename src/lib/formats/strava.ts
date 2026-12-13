// SPDX-License-Identifier: Apache-2.0
import { Gunzip } from 'fflate';
import { getSport, SPORTS, type SportId, type SportRegistry } from '$lib/shared-kernel/sports';
import { err, ok, type Result } from '$lib/shared-kernel/types';
import { FORMAT_LIMITS } from './limits';
import { parseFit, type ParsedActivity } from './fit';
import { parseGpx, type RouteDraft } from './gpx';
import { unzipEntries } from './zip';

/**
 * Strava bulk export layout: one `activities.csv` manifest plus one file per activity,
 * usually `activities/<id>.fit.gz` or `activities/<id>.gpx`. Everything is decoded
 * locally; nothing is uploaded.
 */

/** One activities.csv row: a mapped sport with its activity file, or the honest skip reason. */
export type StravaActivityRow =
	| Readonly<{ ok: true; filename: string; type: string; date: string; sport: SportId }>
	| Readonly<{ ok: false; filename: string | null; type: string | null; reason: string }>;

/** One decoded activity file: FIT samples with laps, or a GPX path with its segments. */
export type StravaActivityFile =
	| Readonly<{ kind: 'fit'; activity: ParsedActivity }>
	| Readonly<{ kind: 'gpx'; route: RouteDraft }>;

/** One archive entry: a decoded activity, or the honest reason it was not decoded. */
export type StravaArchiveEntry =
	| Readonly<{
			ok: true;
			filename: string;
			type: string;
			date: string;
			sport: SportId;
			file: StravaActivityFile;
	  }>
	| Readonly<{
			ok: false;
			/** Manifest facts skip an activity; a missing or undecodable file fails it. */
			kind: 'skipped' | 'failed';
			filename: string | null;
			reason: string;
	  }>;

/** Strava type labels that are this app's built-in ride/run, trainer sessions included. */
const SPORT_ALIASES: Readonly<Record<string, SportId>> = {
	ride: 'ride',
	virtualride: 'ride',
	run: 'run',
	virtualrun: 'run'
};

/** Map one CSV activity type onto a registered sport; an unregistered type stays a skip reason. */
function csvSport(type: string, registry: SportRegistry): Result<SportId> {
	const key = type.trim().toLowerCase();
	const alias = SPORT_ALIASES[key];
	if (alias) return ok(alias);
	const sport = getSport(key, registry);
	return sport.ok ? ok(sport.value.id) : err(`Unsupported activity type: ${type.trim()}`);
}

/** RFC-4180-style field splitting: quoted fields may contain commas, quotes and newlines. */
function parseCsv(text: string): Result<string[][]> {
	if (text.startsWith('﻿')) text = text.slice(1);
	const records: string[][] = [];
	let record: string[] = [];
	let field = '';
	let quoted = false;
	let closed = false;
	const endField = () => {
		record.push(field);
		field = '';
		closed = false;
	};
	for (let i = 0; i < text.length; i++) {
		const char = text[i]!;
		if (quoted) {
			if (char === '"' && text[i + 1] === '"') {
				field += '"';
				i++;
			} else if (char === '"') {
				quoted = false;
				closed = true;
			} else field += char;
		} else if (char === '"' && field === '' && !closed) quoted = true;
		else if (char === '"' || (closed && char !== ',' && char !== '\n' && char !== '\r'))
			return err('activities.csv is malformed: a quoted field is not terminated by a comma.');
		else if (char === ',') endField();
		else if (char === '\n' || char === '\r') {
			if (char === '\r' && text[i + 1] === '\n') i++;
			endField();
			records.push(record);
			record = [];
		} else field += char;
	}
	if (quoted) return err('activities.csv is malformed: a quoted field is never closed.');
	if (field !== '' || record.length || closed) {
		endField();
		records.push(record);
	}
	return ok(records);
}

/**
 * Parse the activities.csv manifest into per-activity rows. Only the sport mapping can
 * reject a row; unknown types are reported rows, never hidden, and a missing Activity
 * Type or Filename column makes the whole manifest an error.
 */
export function parseActivitiesCsv(
	text: string,
	registry: SportRegistry = SPORTS
): Result<readonly StravaActivityRow[]> {
	const csv = parseCsv(text);
	if (!csv.ok) return csv;
	const records = csv.value;
	const header = records[0] ?? [];
	const column = (name: string) => header.findIndex((cell) => cell.trim().toLowerCase() === name);
	const typeColumn = column('activity type');
	const filenameColumn = column('filename');
	const dateColumn = column('activity date');
	if (typeColumn < 0 || filenameColumn < 0)
		return err('activities.csv is missing the Activity Type or Filename column.');
	const rows: StravaActivityRow[] = [];
	for (const record of records.slice(1)) {
		const type = (record[typeColumn] ?? '').trim();
		const filename = (record[filenameColumn] ?? '').trim();
		const date = (record[dateColumn] ?? '').trim();
		if (!type) {
			rows.push({ ok: false, filename: filename || null, type: null, reason: 'No activity type.' });
			continue;
		}
		if (!filename) {
			rows.push({ ok: false, filename: null, type, reason: 'No activity file in the export.' });
			continue;
		}
		const sport = csvSport(type, registry);
		rows.push(
			sport.ok
				? { ok: true, filename, type, date, sport: sport.value }
				: { ok: false, filename, type, reason: sport.error }
		);
	}
	return ok(rows);
}

/** Inflate one gzip member in bounded 1 KiB steps, like the ZIP codec's own inflation. */
function gunzipBounded(input: Uint8Array): Result<Uint8Array> {
	if (input.byteLength > FORMAT_LIMITS.entryBytes)
		return err('The file exceeds the 256 MiB entry limit.');
	try {
		const chunks: Uint8Array[] = [];
		let length = 0;
		const gunzip = new Gunzip((chunk) => {
			length += chunk.length;
			if (length > FORMAT_LIMITS.entryBytes)
				throw new Error('The expanded file exceeds the 256 MiB entry limit.');
			chunks.push(chunk);
		});
		for (let offset = 0; offset < input.length; offset += 1024)
			gunzip.push(input.subarray(offset, offset + 1024), offset + 1024 >= input.length);
		const data = new Uint8Array(length);
		let offset = 0;
		for (const chunk of chunks) {
			data.set(chunk, offset);
			offset += chunk.length;
		}
		return ok(data);
	} catch (error) {
		return err(`Invalid gzip: ${error instanceof Error ? error.message : String(error)}`);
	}
}

/**
 * Decode one activity file by its archive name: `.fit.gz`, `.fit` or `.gpx`. The name
 * decides the codec; the decoded content decides the data, and no measurement is invented.
 */
export function decodeStravaFile(name: string, bytes: Uint8Array): Result<StravaActivityFile> {
	const lower = name.toLowerCase();
	if (lower.endsWith('.fit.gz')) {
		const gunzipped = gunzipBounded(bytes);
		if (!gunzipped.ok) return gunzipped;
		const activity = parseFit(gunzipped.value);
		return activity.ok ? ok({ kind: 'fit', activity: activity.value }) : activity;
	}
	if (lower.endsWith('.fit')) {
		const activity = parseFit(bytes);
		return activity.ok ? ok({ kind: 'fit', activity: activity.value }) : activity;
	}
	if (lower.endsWith('.gpx')) {
		let text: string;
		try {
			text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
		} catch {
			return err('The GPX file is not UTF-8 text.');
		}
		const route = parseGpx(text);
		return route.ok ? ok({ kind: 'gpx', route: route.value }) : route;
	}
	return err(`Unsupported activity file: ${name}`);
}

/**
 * Read one Strava bulk export ZIP: validate the archive, parse activities.csv and decode
 * each mapped activity file. A corrupt archive or manifest is a single honest error;
 * corrupt individual activities are reported entries, never a failed import.
 */
export function readStravaZip(
	bytes: Uint8Array,
	registry: SportRegistry = SPORTS
): Result<readonly StravaArchiveEntry[]> {
	const archive = unzipEntries(bytes);
	if (!archive.ok) return archive;
	const manifest = archive.value.get('activities.csv');
	if (!manifest) return err('The archive has no activities.csv file.');
	let text: string;
	try {
		text = new TextDecoder('utf-8', { fatal: true }).decode(manifest);
	} catch {
		return err('The activities.csv file is not UTF-8 text.');
	}
	const parsed = parseActivitiesCsv(text, registry);
	if (!parsed.ok) return parsed;
	const entries: StravaArchiveEntry[] = [];
	for (const row of parsed.value) {
		if (!row.ok) {
			entries.push({ ok: false, kind: 'skipped', filename: row.filename, reason: row.reason });
			continue;
		}
		const file = archive.value.get(row.filename);
		if (!file) {
			entries.push({
				ok: false,
				kind: 'failed',
				filename: row.filename,
				reason: `No ${row.filename} in the archive.`
			});
			continue;
		}
		const decoded = decodeStravaFile(row.filename, file);
		entries.push(
			decoded.ok
				? {
						ok: true,
						filename: row.filename,
						type: row.type,
						date: row.date,
						sport: row.sport,
						file: decoded.value
					}
				: { ok: false, kind: 'failed', filename: row.filename, reason: decoded.error }
		);
	}
	return ok(entries);
}
