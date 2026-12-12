#!/usr/bin/env node
// SPDX-License-Identifier: Apache-2.0
// Generate the calibrated workout index from the curated library. Runs before dev and build.
// Output (static/workouts/, gitignored): index.json.gz, <category>.json.gz and manifest.json.
// Corrupt sources are logged and skipped; duplicate IDs or unknown categories fail the build.
import { createHash } from 'node:crypto';
import { mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'fflate';
import { loadLib } from './lib/load-ts.mjs';

const root = (path) => fileURLToPath(new URL(`../${path}`, import.meta.url));
const DATA = root('src/lib/contexts/workouts/data');
const OUT = root('static/workouts');

const [{ zwoToSwf }, { parseSwf }, { buildWorkoutIndex, INDEX_CATEGORIES }] = await Promise.all([
	loadLib('formats/zwo-swf.ts'),
	loadLib('formats/swf.ts'),
	loadLib('formats/workout-index.ts')
]);

/** Category folders hold the sources; anything else at that level is ignored. */
async function categories(directory) {
	const entries = await readdir(directory, { withFileTypes: true });
	return entries.filter((entry) => entry.isDirectory()).map((entry) => entry.name).sort();
}

const sources = [];
let skipped = 0;
const skip = (file, reason) => {
	skipped++;
	console.warn(`workout index: skipped ${file}: ${reason}`);
};
const idOf = (stem) => `library:${stem.toLowerCase()}`;

for (const category of await categories(join(DATA, 'library'))) {
	const directory = join(DATA, 'library', category);
	for (const name of (await readdir(directory)).filter((file) => file.endsWith('.zwo')).sort()) {
		const converted = zwoToSwf(await readFile(join(directory, name), 'utf8'));
		if (!converted.ok) skip(name, converted.error);
		else
			sources.push({
				id: idOf(name.slice(0, -4)),
				category,
				workout: converted.value.workout,
				tags: converted.value.tags
			});
	}
}
for (const category of await categories(join(DATA, 'running'))) {
	const directory = join(DATA, 'running', category);
	for (const name of (await readdir(directory)).filter((file) => file.endsWith('.json')).sort()) {
		let json;
		try {
			json = JSON.parse(await readFile(join(directory, name), 'utf8'));
		} catch (error) {
			skip(name, error.message);
			continue;
		}
		const parsed = parseSwf(json);
		if (!parsed.ok) skip(name, parsed.error);
		else sources.push({ id: idOf(name.slice(0, -5)), category, workout: parsed.value, tags: [] });
	}
}

const index = buildWorkoutIndex(sources);
if (!index.ok) {
	console.error(`workout index: ${index.error}`);
	process.exit(1);
}

// A fixed mtime keeps the gzip bytes, and therefore the manifest hash, reproducible.
const gzip = (value) => gzipSync(new TextEncoder().encode(JSON.stringify(value)), { level: 9, mtime: 0 });
const hash = createHash('sha256');
const files = {};
await rm(OUT, { recursive: true, force: true });
await mkdir(OUT, { recursive: true });
for (const [name, value] of [
	['index', index.value.entries],
	...INDEX_CATEGORIES.map((category) => [category, index.value.chunks[category]])
]) {
	const bytes = gzip(value);
	hash.update(bytes);
	await writeFile(join(OUT, `${name}.json.gz`), bytes);
	files[name] = { file: `${name}.json.gz`, bytes: bytes.length };
}
const source = JSON.parse(await readFile(join(DATA, 'library/SOURCE.json'), 'utf8'));
const manifest = {
	format: 1,
	version: hash.digest('hex').slice(0, 16),
	count: index.value.entries.length,
	source: { repository: source.repository, commit: source.commit, license: source.license },
	files
};
await writeFile(join(OUT, 'manifest.json'), `${JSON.stringify(manifest, null, '\t')}\n`);
const total = Object.values(files).reduce((sum, file) => sum + file.bytes, 0);
console.log(
	`workout index: ${manifest.count} workouts, ${skipped} skipped, ${(total / 1024).toFixed(1)} KiB gzip`
);
