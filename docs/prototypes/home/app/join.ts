// SPDX-License-Identifier: Apache-2.0
// Runs after freeze.spec.ts: joins the styles of the copied pages into css/app.css, each style once,
// in the order in which the app loads them.
import { readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

/** Writes css/app.css and removes the separate lists of styles. */
export default function join() {
	const dir = fileURLToPath(new URL('./css/', import.meta.url));
	const lists = readdirSync(dir).filter((name) => name.endsWith('.json'));
	if (!lists.length) return;
	const styles = new Map<string, string>();
	for (const name of lists.sort())
		for (const [id, text] of JSON.parse(readFileSync(dir + name, 'utf8')) as [string, string][])
			// The copied pages have no live map, so its styles only matter for the page around it.
			if (!styles.has(id)) styles.set(id, text);
	const all = [...styles.values()]
		.join('\n')
		.replace(/@font-face\s*\{[^}]*latin-ext[^}]*\}/g, '')
		.replace(/url\("[^"]*figtree-latin-wght-normal\.woff2"\)/g, 'url("../../figtree.woff2")')
		.replace(/url\("?\/@fs[^)]*\)|url\(#default#VML\)/g, 'none')
		.replace(/\/\*[\s\S]*?\*\//g, '')
		.replace(/\n\s*\n+/g, '\n');
	writeFileSync(
		`${dir}app.css`,
		`/* SPDX-License-Identifier: Apache-2.0. Written by join.ts: the styles of the app. */\n${all}`
	);
	for (const name of lists) rmSync(dir + name);
}
