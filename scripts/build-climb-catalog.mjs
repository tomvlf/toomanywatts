#!/usr/bin/env node
// SPDX-License-Identifier: Apache-2.0
// Build deterministic, on-demand climb packs from curated licensed source JSON.
import { createHash } from 'node:crypto';
import { copyFile, mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'fflate';
import { loadLib } from './lib/load-ts.mjs';

const root = (path) => fileURLToPath(new URL(`../${path}`, import.meta.url));
const DATA = root('src/lib/contexts/analysis/data/climbs');
const OUT = root('static/climbs');
const { parseClimbCatalogEntries, catalogBBox } = await loadLib('formats/climb-catalog.ts');
const { encodeClimbGround, encodeClimbMap, splitSide, thinRoad } =
	await loadLib('formats/climb-map.ts');
/** How far a drawn road may lie from the real one, in metres. */
const ROAD_TOLERANCE_M = 20;
/** The most the climbs page may fetch for its climbs. */
const MAP_LIMIT_BYTES = 500 * 1024;

const files = (await readdir(DATA)).filter((name) => /^[a-z]{2}\.json$/.test(name)).sort();
const packs = [];
const everyClimb = [];
let count = 0;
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
	const bytes = gzipSync(new TextEncoder().encode(JSON.stringify(entries)), {
		level: 9,
		mtime: 0
	});
	const packHash = createHash('sha256').update(bytes).digest('hex');
	const packFile = `${country.toLowerCase()}.json.gz`;
	await writeFile(join(OUT, packFile), bytes);
	hash.update(bytes);
	packs.push({
		country,
		file: packFile,
		hash: packHash,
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
const ground = JSON.parse(await readFile(join(DATA, '../ground.json'), 'utf8'));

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
	const digest = createHash('sha256').update(bytes).digest('hex').slice(0, 8);
	const file = `${name}-${digest}.json.gz`;
	await writeFile(join(OUT, file), bytes);
	return { file, bytes: bytes.length };
}
const map = await writeHashed('map', encodeClimbMap(everyClimb.map(mapClimb)));
if (map.bytes > MAP_LIMIT_BYTES) {
	console.error(`climb catalog: the map is ${map.bytes} bytes, over its limit`);
	process.exit(1);
}
const land = await writeHashed('ground', encodeClimbGround(ground));

const manifest = {
	format: 1,
	version: hash.digest('hex').slice(0, 16),
	count,
	map: map.file,
	ground: land.file,
	packs
};
await writeFile(join(OUT, 'manifest.json'), `${JSON.stringify(manifest, null, '\t')}\n`);
const total = packs.reduce((sum, pack) => sum + pack.bytes, 0);
console.log(
	`climb catalog: ${count} climbs in ${packs.length} packs, ${(total / 1024).toFixed(1)} KiB gzip; map ${(map.bytes / 1024).toFixed(1)} KiB, ground ${(land.bytes / 1024).toFixed(1)} KiB`
);
