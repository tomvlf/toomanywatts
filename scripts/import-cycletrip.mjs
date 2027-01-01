#!/usr/bin/env node
// SPDX-License-Identifier: Apache-2.0
// Import the pinned CycleTrip public climb dataset; no proprietary catalog data is read.
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

/** The full path of a file in this project. */
const root = (path) => fileURLToPath(new URL(`../${path}`, import.meta.url));
/** The folder for the climbs. */
const DATA = root('src/lib/contexts/analysis/data/climbs');
/** The folder for files that were downloaded before. */
const CACHE = root('.cache/cycletrip');
/** The exact version of the list. */
const COMMIT = '02251d7';
/** The address of the list. */
const BASE = `https://raw.githubusercontent.com/cycletrip/european-climbs-dataset/${COMMIT}/data`;
await mkdir(DATA, { recursive: true });
await mkdir(CACHE, { recursive: true });

/** Reads a file, and downloads it only the first time. */
async function fetchText(name) {
	const cached = join(CACHE, name);
	try {
		return await readFile(cached, 'utf8');
	} catch {
		// Cache miss: fetch the pinned source below.
	}
	const response = await fetch(`${BASE}/${name}`);
	if (!response.ok) throw new Error(`Cannot fetch CycleTrip ${name}: HTTP ${response.status}`);
	const text = await response.text();
	await writeFile(cached, text);
	return text;
}

/** Reads a table that is stored as text with commas (CSV). */
function csvRows(text) {
	const rows = [];
	let row = [];
	let field = '';
	let quoted = false;
	for (let i = 0; i < text.length; i++) {
		const char = text[i];
		if (char === '"' && quoted && text[i + 1] === '"') {
			field += '"';
			i++;
		} else if (char === '"') {
			quoted = !quoted;
		} else if (char === ',' && !quoted) {
			row.push(field);
			field = '';
		} else if ((char === '\n' || char === '\r') && !quoted) {
			if (char === '\r' && text[i + 1] === '\n') i++;
			row.push(field);
			field = '';
			if (row.some((value) => value.length)) rows.push(row);
			row = [];
		} else {
			field += char;
		}
	}
	if (field.length || row.length) {
		row.push(field);
		rows.push(row);
	}
	return rows;
}

/** The distance between two places, in metres. */
function haversineMetres(a, b) {
	const rad = Math.PI / 180;
	const dLat = (b.lat - a.lat) * rad;
	const dLng = (b.lng - a.lng) * rad * Math.cos(((a.lat + b.lat) / 2) * rad);
	return 6_371_000 * Math.sqrt(dLat * dLat + dLng * dLng);
}

/** Puts points along a road at equal distances, in metres. */
function resampleLine(coordinates, spacingM = 200) {
	if (!Array.isArray(coordinates) || coordinates.length < 2) return [];
	const points = coordinates
		.filter((point) => Array.isArray(point) && point.length >= 2)
		.map(([lng, lat]) => ({ lat, lng }));
	const out = [{ ...points[0] }];
	let travelled = 0;
	let next = spacingM;
	for (let i = 1; i < points.length; i++) {
		const a = points[i - 1];
		const b = points[i];
		const length = haversineMetres(a, b);
		if (!length) continue;
		let from = 0;
		while (travelled + length - from >= next) {
			const fraction = (next - travelled) / length;
			out.push({
				lat: a.lat + (b.lat - a.lat) * fraction,
				lng: a.lng + (b.lng - a.lng) * fraction
			});
			next += spacingM;
		}
		travelled += length;
	}
	const top = points.at(-1);
	if (out.at(-1)?.lat !== top.lat || out.at(-1)?.lng !== top.lng) out.push({ ...top });
	return out;
}

/** The table with the climbs. */
const csv = csvRows(await fetchText('climbs.csv'));
/** The names of the columns. */
const header = csv.shift();
/** The place of each column. */
const columns = Object.fromEntries(header.map((name, index) => [name, index]));
/** The roads on the map. */
const geojson = JSON.parse(await fetchText('sides.geojson'));
/** The road of each side of a climb. */
const bySide = new Map();
for (const feature of geojson.features ?? []) {
	const props = feature.properties ?? {};
	const key = `${props.climb_slug}|${props.side}`;
	bySide.set(key, feature.geometry?.coordinates ?? []);
}

/** The climbs of each country. */
const imported = new Map();
for (const row of csv) {
	/** The text in one column. */
	const get = (name) => row[columns[name]]?.trim() ?? '';
	const slug = get('climb_slug');
	const side = get('side');
	const country = get('country').toUpperCase();
	const coordinates = bySide.get(`${slug}|${side}`);
	if (!slug || !side || !country || !coordinates) continue;
	const sideId = side
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, '-')
		.replace(/^-|-$/g, '');
	const climb = {
		id: `cycletrip:${slug}:${sideId}`,
		name: get('climb_name') || slug,
		aliases: [],
		variant: side,
		country,
		checkpoints: resampleLine(coordinates),
		lengthM: Number(get('length_km')) * 1000,
		published: {
			gainM: get('elevation_gain_m') ? Number(get('elevation_gain_m')) : undefined,
			avgGrade: get('avg_grade_pct') ? Number(get('avg_grade_pct')) : undefined,
			maxGrade: get('max_grade_pct') ? Number(get('max_grade_pct')) : undefined,
			category: get('category') || undefined
		},
		wikidata: get('wikidata_id') || undefined,
		source: 'cycletrip',
		licence: 'CC-BY-4.0'
	};
	if (climb.checkpoints.length < 2) continue;
	const pack = imported.get(country) ?? [];
	pack.push(climb);
	imported.set(country, pack);
}

for (const [country, entries] of imported) {
	const file = join(DATA, `${country.toLowerCase()}.json`);
	let manual = [];
	try {
		manual = JSON.parse(await readFile(file, 'utf8'));
	} catch {
		// A first import starts with no manual source file.
	}
	const byId = new Map(manual.map((entry) => [entry.id, entry]));
	// The list itself has no other names, so the ones already here were added by hand: keep them.
	for (const entry of entries)
		byId.set(entry.id, { ...entry, aliases: byId.get(entry.id)?.aliases ?? entry.aliases });
	await writeFile(
		file,
		`${JSON.stringify(
			// A new climb comes after the ones already here, so a repeated import changes nothing.
			[...byId.values()],
			null,
			'\t'
		)}\n`
	);
}
/** What is written down about the other sources, which this import must not wipe. */
let sources = {};
try {
	sources = JSON.parse(await readFile(join(DATA, 'SOURCE.json'), 'utf8'));
} catch {
	// A first import starts without it.
}
await writeFile(
	join(DATA, 'SOURCE.json'),
	`${JSON.stringify(
		{
			...sources,
			repository: 'https://github.com/cycletrip/european-climbs-dataset',
			commit: COMMIT,
			release: 'v1.0.0',
			zenodo: '10.5281/zenodo.22759250',
			license: 'CC-BY-4.0',
			roadGeometryLicense: 'ODbL-1.0',
			spacingM: 200
		},
		null,
		'\t'
	)}\n`
);
console.log(
	`CycleTrip imported: ${[...imported.values()].reduce((sum, entries) => sum + entries.length, 0)} sides`
);
