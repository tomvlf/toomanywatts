// SPDX-License-Identifier: Apache-2.0
import { Gunzip } from 'fflate';
import { getSport, SPORTS, type SportId, type SportRegistry } from '$lib/shared-kernel/sports';
import type { ActivityKind } from '$lib/shared-kernel/activity-kind';
import { err, ok, type Result } from '$lib/shared-kernel/types';
import { FORMAT_LIMITS } from './limits';
import { parseFit, type ParsedActivity } from './fit';
import { parseGpx, type RouteDraft } from './gpx';
import { parseTcx } from './tcx';
import { openZip, type ByteSource } from './zip';

/**
 * Strava bulk export layout: one `activities.csv` manifest plus one file per activity,
 * usually `activities/<id>.fit.gz` or `activities/<id>.gpx`. Everything is decoded
 * locally; nothing is uploaded.
 *
 * Strava localizes the archive by athlete locale: the header names, dates, numbers and
 * the activity-type labels are all translated. The manifest therefore resolves
 * structurally — known header aliases first, then language-independent value shapes,
 * and the wide GDPR generation's column order, which is fixed in every language. The
 * machine activity file (FIT) keeps the authority over sport and timestamps; the
 * manifest is a fallback, never the source of invented data.
 */

/** One activities.csv row: its activity file, type label and mapped sport, or a skip. */
export type StravaActivityRow =
	| Readonly<{
			/** The row names an activity file. */
			ok: true;
			/** Where the activity's file is in the archive. */
			filename: string;
			/** Localized type label, kept for honest reporting; null when unresolvable. */
			type: string | null;
			/** The date as the manifest writes it, in the athlete's own language. */
			date: string;
			/** The athlete's title for the activity; null when the manifest carries none. */
			name: string | null;
			/** The kind the localized type names (Mountain Bike Ride), null for a plain one. */
			kind: ActivityKind | null;
			/** Mapped sport; null defers the decision to the activity file's own metadata. */
			sport: SportId | null;
	  }>
	/** A row that cannot be used, with the reason. */
	| Readonly<{ ok: false; filename: string | null; type: string | null; reason: string }>;

/** One decoded activity file: FIT samples with laps, or a GPX path with its segments. */
export type StravaActivityFile =
	| Readonly<{ kind: 'fit'; activity: ParsedActivity }>
	| Readonly<{ kind: 'gpx' | 'tcx'; route: RouteDraft }>;

/** One archive entry: a decoded activity, or the honest reason it was not decoded. */
export type StravaArchiveEntry =
	| Readonly<{
			/** The activity was read. */
			ok: true;
			/** Where its file is in the archive. */
			filename: string;
			/** Localized manifest label; null when the manifest carried none. */
			type: string | null;
			/** The date as the manifest writes it. */
			date: string;
			/** Manifest title, else a GPX file's own name; null when neither has one. */
			name: string | null;
			/** Manifest kind, else the FIT file's sub-sport; null when neither names one. */
			kind: ActivityKind | null;
			/** The sport it is stored under. */
			sport: SportId;
			/** What was in the file. */
			file: StravaActivityFile;
	  }>
	| Readonly<{
			/** The activity was not read. */
			ok: false;
			/** Manifest facts skip an activity; a missing or undecodable file fails it. */
			kind: 'skipped' | 'failed';
			/** The file it was about, if the manifest names one. */
			filename: string | null;
			/** Why, in words for the import screen. */
			reason: string;
	  }>;

/** Lowercase, diacritics-stripped, letters-and-digits-only form of a header or type name. */
function normalizeLabel(value: string): string {
	return value
		.normalize('NFD')
		.replace(/[\u0300-\u036f]/g, '')
		.toLowerCase()
		.replace(/[^a-z0-9]/g, '');
}

/** Longest activity title kept; a longer manifest cell is cut, never rejected. */
export const MAX_NAME_LENGTH = 200;

/**
 * Header names (normalized) for the columns the import needs, across the known export
 * locales. Unlisted locales resolve by value shape and the GDPR layout instead.
 */
const COLUMN_ALIASES: Readonly<Record<'type' | 'filename' | 'date' | 'name', readonly string[]>> = {
	type: ['activitytype', 'activiteitstype'],
	name: ['activityname', 'naamactiviteit', 'activiteitsnaam', 'namederaktivitat', 'nomdelactivite'],
	filename: ['filename', 'bestandsnaam', 'activityfilename'],
	date: ['activitydate', 'datumvanactiviteit', 'startdatelocal', 'startdate']
};

/**
 * Localized activity-type labels (normalized) that are this app's built-in ride/run,
 * trainer sessions, ride variants and trail runs included. The French and Italian names come
 * from Strava's help page about sport types. Unlisted labels defer to the file.
 */
const TYPE_SPORTS: Readonly<Record<string, SportId>> = {
	ride: 'ride',
	virtualride: 'ride',
	mountainbikeride: 'ride',
	emountainbikeride: 'ride',
	ebikeride: 'ride',
	gravelride: 'ride',
	fietsrit: 'ride',
	virtuelefietsrit: 'ride',
	mountainbikerit: 'ride',
	mountainbikeritde: 'ride',
	gravelrit: 'ride',
	radfahren: 'ride',
	virtuellesradfahren: 'ride',
	mountainbiking: 'ride',
	gravelbiking: 'ride',
	sortievelo: 'ride',
	sortieavelo: 'ride',
	cyclisme: 'ride',
	vtt: 'ride',
	gravel: 'ride',
	paseoenbicicleta: 'ride',
	uscita: 'ride',
	ciclismo: 'ride',
	run: 'run',
	virtualrun: 'run',
	hardlopen: 'run',
	virtueelhardlopen: 'run',
	lauf: 'run',
	virtuell: 'run',
	course: 'run',
	courseapied: 'run',
	corsa: 'run',
	correr: 'run',
	trail: 'run',
	trailrun: 'run',
	trailrunning: 'run',
	swim: 'swim',
	swimming: 'swim',
	poolswim: 'swim',
	lapswimming: 'swim',
	openwaterswim: 'swim',
	openwater: 'swim',
	zwemmen: 'swim',
	openwaterzwemmen: 'swim',
	natation: 'swim',
	nageeneaulibre: 'swim',
	schwimmen: 'swim',
	freiwasserschwimmen: 'swim',
	nuoto: 'swim',
	natacion: 'swim',
	natacao: 'swim',
	row: 'row',
	rowing: 'row',
	virtualrow: 'row',
	virtualrowing: 'row',
	indoorrowing: 'row',
	roeien: 'row',
	virtueelroeien: 'row',
	aviron: 'row',
	avironvirtuel: 'row',
	rudern: 'row',
	virtuellesrudern: 'row',
	canottaggio: 'row',
	remo: 'row'
};

/** Localized type labels (normalized) that name a kind of ride or run. */
const TYPE_KINDS: Readonly<Record<string, ActivityKind>> = {
	virtualride: 'indoor',
	virtuelefietsrit: 'indoor',
	virtuellesradfahren: 'indoor',
	virtualrun: 'indoor',
	virtueelhardlopen: 'indoor',
	mountainbikeride: 'mtb',
	mountainbikerit: 'mtb',
	mountainbikeritde: 'mtb',
	mountainbiking: 'mtb',
	vtt: 'mtb',
	emountainbikeride: 'ebike',
	ebikeride: 'ebike',
	gravelride: 'gravel',
	gravelrit: 'gravel',
	gravelbiking: 'gravel',
	gravel: 'gravel',
	trail: 'trail',
	trailrun: 'trail',
	trailrunning: 'trail',
	poolswim: 'pool',
	lapswimming: 'pool',
	openwaterswim: 'open-water',
	openwater: 'open-water',
	openwaterzwemmen: 'open-water',
	nageeneaulibre: 'open-water',
	freiwasserschwimmen: 'open-water',
	virtualrow: 'indoor',
	virtualrowing: 'indoor',
	indoorrowing: 'indoor',
	virtueelroeien: 'indoor',
	avironvirtuel: 'indoor',
	virtuellesrudern: 'indoor'
};

/** Map one localized activity type onto a registered sport; unknown labels stay null. */
function csvSport(type: string, registry: SportRegistry): SportId | null {
	const key = normalizeLabel(type);
	if (TYPE_SPORTS[key]) return TYPE_SPORTS[key];
	const sport = getSport(key, registry);
	return sport.ok ? sport.value.id : null;
}

/** The manifest columns the import needs; the type and date may stay unresolved. */
interface ManifestColumns {
	/** The column with the path of the activity file, counted from 0. */
	filename: number;
	/** The column with the type of activity. */
	type: number | null;
	/** The column with the date. */
	date: number | null;
	/** The column with the title. */
	name: number | null;
}

/** Share of data rows whose value in one column passes the test; empty manifests probe 0. */
function valueShare(rows: string[][], column: number, test: (value: string) => boolean): number {
	return rows.length
		? rows.filter((row) => test((row[column] ?? '').trim())).length / rows.length
		: 0;
}

/**
 * Resolve which manifest column carries each field, structurally: known header aliases
 * first (the last match wins, because the GDPR generation repeats localized display
 * columns before raw ones), then language-independent value shapes — the file column is
 * recognizable by its `activities/<id>.` paths, the date column by its date-time text —
 * and the wide GDPR generation's column order, which is fixed in every language.
 */
function resolveManifestColumns(header: string[], rows: string[][]): Result<ManifestColumns> {
	const normalized = header.map(normalizeLabel);
	/** The column whose heading is a known name for this field; null when there is none. */
	const alias = (field: keyof typeof COLUMN_ALIASES): number | null => {
		let found: number | null = null;
		for (let index = 0; index < normalized.length; index++)
			if (COLUMN_ALIASES[field].includes(normalized[index]!)) found = index;
		return found;
	};
	/** The column in which enough values look right, for when the headings are unknown. */
	const probe = (test: (value: string) => boolean, share: number): number | null => {
		const found = header.findIndex((_, index) => valueShare(rows, index, test) >= share);
		return found >= 0 ? found : null;
	};
	let filename = alias('filename');
	let type = alias('type');
	let date = alias('date');
	let name = alias('name');
	if (filename === null) filename = probe((value) => /^activities\/\d+\./i.test(value), 0.9);
	if (date === null)
		date = probe(
			(value) => /(^|[^0-9])\d{4}[^0-9]/.test(value) && /\d{1,2}:\d{2}/.test(value),
			0.8
		);
	// The GDPR generation keeps one column order in every language; its anchors validate it.
	if (header.length >= 60 && filename === 12) {
		date ??= 1;
		name ??= 2;
		type ??= 3;
	}
	if (filename === null) return err('activities.csv has no recognizable Filename column.');
	return ok({ filename, type, date, name });
}

/** RFC-4180-style field splitting: quoted fields may contain commas, quotes and newlines. */
function parseCsv(text: string): Result<string[][]> {
	if (text.startsWith('﻿')) text = text.slice(1);
	const records: string[][] = [];
	let record: string[] = [];
	let field = '';
	let quoted = false;
	let closed = false;
	/** Ends one field of the row and begins the next. */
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
 * Parse the localized activities.csv manifest into per-activity rows. The file column is
 * required; the type label and its mapped sport may be absent, because the machine
 * activity file can supply the sport itself. A row without its file is the only
 * manifest-level skip; every other decision waits for the decoded file.
 */
export function parseActivitiesCsv(
	text: string,
	registry: SportRegistry = SPORTS
): Result<readonly StravaActivityRow[]> {
	const csv = parseCsv(text);
	if (!csv.ok) return csv;
	const records = csv.value;
	const columns = resolveManifestColumns(records[0] ?? [], records.slice(1));
	if (!columns.ok) return columns;
	const rows: StravaActivityRow[] = [];
	for (const record of records.slice(1)) {
		const filename = (record[columns.value.filename] ?? '').trim();
		const type = columns.value.type !== null ? (record[columns.value.type] ?? '').trim() : '';
		const date = columns.value.date !== null ? (record[columns.value.date] ?? '').trim() : '';
		const name = columns.value.name !== null ? (record[columns.value.name] ?? '').trim() : '';
		if (!filename) {
			rows.push({
				ok: false,
				filename: null,
				type: type || null,
				reason: 'No activity file in the export.'
			});
			continue;
		}
		rows.push({
			ok: true,
			filename,
			type: type || null,
			date,
			name: name ? name.slice(0, MAX_NAME_LENGTH) : null,
			kind: type ? (TYPE_KINDS[normalizeLabel(type)] ?? null) : null,
			sport: type ? csvSport(type, registry) : null
		});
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
	if (lower.endsWith('.gpx.gz')) {
		const gunzipped = gunzipBounded(bytes);
		if (!gunzipped.ok) return gunzipped;
		return decodeStravaFile(name.slice(0, -3), gunzipped.value);
	}
	if (lower.endsWith('.tcx.gz')) {
		const gunzipped = gunzipBounded(bytes);
		if (!gunzipped.ok) return gunzipped;
		return decodeStravaFile(name.slice(0, -3), gunzipped.value);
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
	if (lower.endsWith('.tcx')) {
		let text: string;
		try {
			text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
		} catch {
			return err('The TCX file is not UTF-8 text.');
		}
		const route = parseTcx(text);
		return route.ok ? ok({ kind: 'tcx', route: route.value }) : route;
	}
	return err(`Unsupported activity file: ${name}`);
}

/** An opened bulk export: its manifest row count and a lazy, row-ordered decoder. */
export type StravaArchive = Readonly<{
	/** Manifest rows; every row ends in exactly one entry. */
	total: number;
	/**
	 * Decode the rows in manifest order, one activity file at a time. Only files the
	 * manifest names are inflated, and nothing is kept between rows, so a caller that
	 * consumes entries as they come holds one activity in memory, not the whole archive.
	 */
	entries(): Generator<StravaArchiveEntry, void, undefined>;
}>;

/**
 * Open one Strava bulk export ZIP: validate the archive directory and parse activities.csv.
 * A corrupt archive or manifest is a single honest error; a missing or corrupt activity
 * file is a failed entry when its row is decoded, never a failed import. Files the
 * manifest does not name (media, routes, profile data) are never inflated.
 */
export function openStravaZip(
	input: Uint8Array | ByteSource,
	registry: SportRegistry = SPORTS
): Result<StravaArchive> {
	const archive = openZip(input);
	if (!archive.ok) return archive;
	const manifest = archive.value.read('activities.csv');
	if (!manifest) return err('The archive has no activities.csv file.');
	if (!manifest.ok) return manifest;
	let text: string;
	try {
		text = new TextDecoder('utf-8', { fatal: true }).decode(manifest.value);
	} catch {
		return err('The activities.csv file is not UTF-8 text.');
	}
	const parsed = parseActivitiesCsv(text, registry);
	if (!parsed.ok) return parsed;
	const rows = parsed.value;
	const zip = archive.value;
	return ok({
		total: rows.length,
		/** Reads the activities one at a time, so the whole archive is never in memory. */
		*entries() {
			for (const row of rows) yield decodeRow(zip.read.bind(zip), row);
		}
	});
}

/** One manifest row to its entry; the file is read only for a row that maps. */
function decodeRow(
	read: (name: string) => Result<Uint8Array> | undefined,
	row: StravaActivityRow
): StravaArchiveEntry {
	if (!row.ok) return { ok: false, kind: 'skipped', filename: row.filename, reason: row.reason };
	const file = read(row.filename);
	if (!file)
		return {
			ok: false,
			kind: 'failed',
			filename: row.filename,
			reason: `No ${row.filename} in the archive.`
		};
	if (!file.ok) return { ok: false, kind: 'failed', filename: row.filename, reason: file.error };
	const decoded = decodeStravaFile(row.filename, file.value);
	if (!decoded.ok)
		return { ok: false, kind: 'failed', filename: row.filename, reason: decoded.error };
	// The machine activity file keeps the authority; the localized manifest is a fallback.
	const fileSport =
		decoded.value.kind === 'fit' ? decoded.value.activity.sport : decoded.value.route.sport;
	const sport = fileSport ?? row.sport;
	if (!sport)
		return {
			ok: false,
			kind: 'skipped',
			filename: row.filename,
			reason: row.type
				? `Unsupported activity type: ${row.type}`
				: 'No activity type in the manifest or the file.'
		};
	return {
		ok: true,
		filename: row.filename,
		type: row.type,
		date: row.date,
		name: row.name ?? (decoded.value.kind === 'fit' ? null : decoded.value.route.name),
		kind: row.kind ?? (decoded.value.kind === 'fit' ? (decoded.value.activity.kind ?? null) : null),
		sport,
		file: decoded.value
	};
}

/**
 * Read one Strava bulk export ZIP into every entry at once; see `openStravaZip`, which
 * large imports use instead to keep one activity in memory at a time.
 * `onProgress` hears `(0, total)` once the manifest is parsed, then once per manifest row
 * after that row is decoded or refused, so callers can show how much work is left.
 */
export function readStravaZip(
	bytes: Uint8Array,
	registry: SportRegistry = SPORTS,
	onProgress?: (done: number, total: number) => void
): Result<readonly StravaArchiveEntry[]> {
	const archive = openStravaZip(bytes, registry);
	if (!archive.ok) return archive;
	const { total } = archive.value;
	onProgress?.(0, total);
	const entries: StravaArchiveEntry[] = [];
	for (const entry of archive.value.entries()) {
		entries.push(entry);
		onProgress?.(entries.length, total);
	}
	return ok(entries);
}
