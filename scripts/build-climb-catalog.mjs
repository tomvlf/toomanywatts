#!/usr/bin/env node
// SPDX-License-Identifier: Apache-2.0
// Build deterministic, on-demand climb packs from curated licensed source JSON.
import { createHash } from 'node:crypto';
import { copyFile, mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'fflate';
import { loadLib } from './lib/load-ts.mjs';

/** The full path of a file in this project. */
const root = (path) => fileURLToPath(new URL(`../${path}`, import.meta.url));
/** The folder with the known climbs. */
const DATA = root('src/lib/contexts/analysis/data/climbs');
/** The folder the app downloads them from. */
const OUT = root('static/climbs');
/** Checks the climbs, and finds the part of the map they cover. */
const { parseClimbCatalogEntries, catalogBBox } = await loadLib('formats/climb-catalog.ts');
/** Makes the small files for the climbs page. */
const { encodeClimbGround, encodeClimbMap, splitSide, thinRoad } =
	await loadLib('formats/climb-map.ts');
/** How far a drawn road may lie from the real one, in metres. */
const ROAD_TOLERANCE_M = 20;
/** The most the climbs page may fetch for its climbs. */
const MAP_LIMIT_BYTES = 500 * 1024;

/** One file for each country. */
const files = (await readdir(DATA)).filter((name) => /^[a-z]{2}\.json$/.test(name)).sort();
/** What was made for each country. */
const packs = [];
/** The climbs of all countries. */
const everyClimb = [];
/** How many climbs there are. */
let count = 0;
/** A short code that changes when a climb changes. */
const hash = createHash('sha256');

await rm(OUT, { recursive: true, force: true });
await mkdir(OUT, { recursive: true });
// Keep data licences and provenance beside the packs in static-only deployments.
await Promise.all([
	copyFile(join(DATA, 'NOTICE'), join(OUT, 'NOTICE.txt')),
	copyFile(join(DATA, 'SOURCE.json'), join(OUT, 'SOURCE.json'))
]);

for (const file of files) {
	let json;
	try {
		json = JSON.parse(await readFile(join(DATA, file), 'utf8'));
	} catch (error) {
		console.error(`climb catalog: invalid ${file}: ${error.message}`);
		process.exit(1);
	}
	const parsed = parseClimbCatalogEntries(json);
	if (!parsed.ok) {
		console.error(`climb catalog: invalid ${file}: ${parsed.error}`);
		process.exit(1);
	}
	const country = file.slice(0, -5).toUpperCase();
	const entries = parsed.value.filter((entry) => entry.country === country);
	if (entries.length !== parsed.value.length) {
		console.error(`climb catalog: ${file} contains entries outside ${country}`);
		process.exit(1);
	}
	const bbox = catalogBBox(entries.flatMap((entry) => entry.checkpoints));
	if (!bbox) continue;
	const { file: packFile, bytes, digest } = await writeHashed(country.toLowerCase(), entries);
	hash.update(bytes);
	packs.push({
		country,
		file: packFile,
		hash: digest,
		bytes: bytes.length,
		count: entries.length,
		bbox,
		licences: [...new Set(entries.map((entry) => entry.licence))]
	});
	count += entries.length;
	everyClimb.push(...entries);
}

/** Heights by climb ID, sampled once by scripts/sample-climb-heights.mjs. */
const heights = JSON.parse(await readFile(join(DATA, '../climb-heights.json'), 'utf8'));
/** Land, rivers and towns. */
const ground = JSON.parse(await readFile(join(DATA, '../ground.json'), 'utf8'));

/** What the climbs page needs to know of one climb. */
function mapClimb(entry) {
	const split = entry.variant ? { name: entry.name, side: entry.variant } : splitSide(entry.name);
	const profile = heights[entry.id] ?? null;
	const gain = entry.published?.gainM ?? null;
	const sampled = gain === null && profile ? Math.round((profile.at(-1) - profile[0]) / 10) : null;
	return {
		id: entry.id,
		name: split.name,
		side: split.side,
		aliases: entry.aliases,
		lengthM: Math.round(entry.lengthM),
		gainM: gain ?? sampled,
		gainSampled: sampled !== null,
		maxGrade: entry.published?.maxGrade ?? null,
		category: entry.published?.category ?? null,
		heights: profile,
		road: thinRoad(entry.checkpoints, ROAD_TOLERANCE_M)
	};
}
/** Write one file under a name that changes with its content, so a new one is always fetched. */
async function writeHashed(name, value) {
	const bytes = gzipSync(new TextEncoder().encode(JSON.stringify(value)), { level: 9, mtime: 0 });
	const digest = createHash('sha256').update(bytes).digest('hex');
	const file = `${name}-${digest.slice(0, 8)}.json.gz`;
	await writeFile(join(OUT, file), bytes);
	return { file, bytes, digest };
}
/** The file with all climbs for the map. */
const map = await writeHashed('map', encodeClimbMap(everyClimb.map(mapClimb)));
if (map.bytes.length > MAP_LIMIT_BYTES) {
	console.error(`climb catalog: the map is ${map.bytes.length} bytes, over its limit`);
	process.exit(1);
}
/** The file with land, rivers and towns. */
const land = await writeHashed('ground', encodeClimbGround(ground));

/** The list of all files, which the app reads first. */
const manifest = {
	format: 1,
	version: hash.digest('hex').slice(0, 16),
	count,
	map: map.file,
	ground: land.file,
	packs
};
await writeFile(join(OUT, 'manifest.json'), `${JSON.stringify(manifest, null, '\t')}\n`);
/** The size of all files together, in bytes. */
const total = packs.reduce((sum, pack) => sum + pack.bytes, 0);
console.log(
	`climb catalog: ${count} climbs in ${packs.length} packs, ${(total / 1024).toFixed(1)} KiB gzip; map ${(map.bytes.length / 1024).toFixed(1)} KiB, ground ${(land.bytes.length / 1024).toFixed(1)} KiB`
);
