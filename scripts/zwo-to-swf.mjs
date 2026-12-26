#!/usr/bin/env node
// SPDX-License-Identifier: Apache-2.0
// Convert Zwift .zwo files to the internal SWF JSON. Usage:
//   node scripts/zwo-to-swf.mjs <file.zwo>            print SWF JSON
//   node scripts/zwo-to-swf.mjs --check <dir|file...> report files that do not convert
import { readdir, readFile, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { loadLib } from './lib/load-ts.mjs';

/** Reads a workout file. */
const { zwoToSwf } = await loadLib('formats/zwo-swf.ts');
/** The words behind the command. */
const args = process.argv.slice(2);
/** Whether to only check the files. */
const check = args[0] === '--check';
/** The files and folders to read. */
const inputs = check ? args.slice(1) : args;
if (!inputs.length) {
	console.error('Usage: node scripts/zwo-to-swf.mjs [--check] <file.zwo|dir>...');
	process.exit(2);
}

/** The files in a folder, or the file itself. */
async function expand(path) {
	if (!(await stat(path)).isDirectory()) return [path];
	const names = (await readdir(path)).filter((name) => name.endsWith('.zwo')).sort();
	return names.map((name) => join(path, name));
}

/** All files to read. */
const files = (await Promise.all(inputs.map(expand))).flat();
/** How many could not be read. */
let failed = 0;
for (const file of files) {
	const result = zwoToSwf(await readFile(file, 'utf8'));
	if (!result.ok) {
		failed++;
		console.error(`${file}: ${result.error}`);
	} else if (!check) {
		console.log(JSON.stringify(result.value.workout, null, '\t'));
	}
}
if (check) console.log(`${files.length - failed}/${files.length} converted`);
process.exit(failed ? 1 : 0);
