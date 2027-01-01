// SPDX-License-Identifier: Apache-2.0
/**
 * @file Finds files that nothing uses any more: whatever the pages, the workers and the service
 * worker do not reach through their imports is dead weight.
 */

import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { expect, it } from 'vitest';
import { files } from './files';

/** SvelteKit itself opens the pages, the hooks and the service worker. */
const ENTRANCES =
	/^src\/(routes\/.*\+[^/]+|hooks[^/]*|service-worker|app\.d)\.(ts|js|svelte)$|^src\/routes\/\+/;
/**
 * Not reached by an import: stand-ins and data for tests, descriptions for the type check only
 * (also the events a context adds to EventMap), the coach's module.ts, which every context must
 * have (context-map.test.ts) though composition binds the coach itself, and the public welcome page, which is built apart.
 */
const OUTSIDE =
	/__fixtures__\/|\.fixture\.ts$|\/(goal-)?memory\.ts$|\/messages\/exercise\.ts$|\.d\.ts$|\/domain\/events\.ts$|\/coaching\/module\.ts$|\/welcome(\/|\.js$)/;

/** A pattern of import.meta.glob as a rule for paths. */
const globbed = (from: string, pattern: string) => {
	const path = pattern.startsWith('.')
		? join(dirname(from), pattern).replaceAll('\\', '/')
		: pattern.replace(/^\//, '').replace(/^\$lib/, 'src/lib');
	const rule = path
		.split(/(\*\*\/|\*)/)
		.map((part) =>
			part === '**/'
				? '(?:.*/)?'
				: part === '*'
					? '[^/]*'
					: part.replace(/[.+()[\]$^|?{}\\]/g, '\\$&')
		)
		.join('');
	return new RegExp(`^${rule}$`);
};

it('has no file in the app that nothing uses', () => {
	const byPath = new Map(files.map((item) => [item.file, item]));
	/** The file an import means: with or without its ending, or the index of a folder. */
	const find = (path: string) =>
		[
			path,
			`${path}.ts`,
			`${path}.js`,
			`${path}.svelte`,
			`${path}/index.ts`,
			path.replace(/\.js$/, '.ts')
		]
			.map((name) => byPath.get(name))
			.find(Boolean);
	const reached = new Set<string>();
	const waiting = files.filter(({ file }) => ENTRANCES.test(file));
	// The build scripts read a few of the app's own files too: 'src/lib/…', or loadLib('formats/…').
	for (const script of readdirSync('scripts').filter((name) => name.endsWith('.mjs')))
		for (const [, lib, path] of readFileSync(join('scripts', script), 'utf8').matchAll(
			/(loadLib\()?['"`](?:\.\.?\/)?([\w$./-]+\.(?:ts|js))['"`]/g
		)) {
			const found = find(lib ? `src/lib/${path}` : path!);
			if (found) waiting.push(found);
		}
	for (let item = waiting.pop(); item; item = waiting.pop()) {
		if (reached.has(item.file)) continue;
		reached.add(item.file);
		const urls = Array.from(item.code.matchAll(/new URL\(\s*['"`](\.[^'"`]+)['"`]/g), ([, path]) =>
			join(dirname(item!.file), path!).replaceAll('\\', '/')
		);
		for (const path of [...item.imports, ...urls]) {
			const found = find(path.replace(/\?.*$/, ''));
			if (found) waiting.push(found);
		}
		for (const [, list] of item.source.matchAll(
			/import\.meta\.glob(?:<[^(]*>)?\(\s*(\[[^\]]*\]|['"`][^'"`]+['"`])/g
		))
			for (const [, pattern] of list!.matchAll(/['"`]([^'"`]+)['"`]/g))
				if (!pattern!.startsWith('!')) {
					const rule = globbed(item.file, pattern!);
					waiting.push(...files.filter(({ file }) => rule.test(file)));
				}
	}
	const unused = files
		.map(({ file }) => file)
		.filter((file) => !reached.has(file) && !OUTSIDE.test(file));
	expect(unused).toEqual([]);
});
