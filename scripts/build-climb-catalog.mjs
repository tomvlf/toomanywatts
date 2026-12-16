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
const [{ parseClimbCatalogEntries, catalogBBox }, zod] = await Promise.all([
	loadLib('formats/climb-catalog.ts'),
	Promise.resolve(null)
]);
void zod;

const files = (await readdir(DATA)).filter((name) => /^[a-z]{2}\.json$/.test(name)).sort();
const packs = [];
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
}

const manifest = {
	format: 1,
	version: hash.digest('hex').slice(0, 16),
	count,
	packs
};
await writeFile(join(OUT, 'manifest.json'), `${JSON.stringify(manifest, null, '\t')}\n`);
const total = packs.reduce((sum, pack) => sum + pack.bytes, 0);
console.log(`climb catalog: ${count} climbs in ${packs.length} packs, ${(total / 1024).toFixed(1)} KiB gzip`);
