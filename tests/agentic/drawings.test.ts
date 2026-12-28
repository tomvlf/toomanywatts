// SPDX-License-Identifier: Apache-2.0
/**
 * @file Keeps the drawings safe: they become part of the page as text, so that text may only come
 * from src/lib/ui/art, and it never holds a style, a script, a link or the page itself.
 */
import { readFileSync, readdirSync } from 'node:fs';
import { expect, it } from 'vitest';
import { files } from './files';

const FOLDER = 'src/lib/ui/art/';
const art = readdirSync(FOLDER)
	.filter((name) => name.endsWith('.js'))
	.map((name) => ({ name, code: readFileSync(FOLDER + name, 'utf8') }));

it('turns text into a picture in one place only', () => {
	const used = files.filter(({ code }) => /\{@html\b|\.innerHTML\b|insertAdjacentHTML/.test(code));
	expect(used.map(({ file }) => file)).toEqual([`${FOLDER}Drawing.svelte`]);
});

it('keeps styles, scripts, links and the page out of the drawings', () => {
	expect(art.length).toBeGreaterThan(2);
	const wrong = art.flatMap(({ name, code }) => {
		const bare = code.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|\s)\/\/.*$/gm, '');
		return [
			/\sstyle=/,
			/<(script|style|foreignObject|image|a)\b/i,
			/\son\w+=/i,
			/href|https?:/i,
			/\b(document|globalThis|localStorage|innerWidth|fetch|eval)\b/,
			/\bwindow\./
		]
			.filter((rule) => rule.test(bare))
			.map((rule) => `${name}: ${rule}`);
	});
	expect(wrong).toEqual([]);
});

it('gives every clip and gradient a name of its own', () => {
	const fixed = art.filter(({ code }) => /\sid="(?!\$\{)/.test(code)).map(({ name }) => name);
	expect(fixed).toEqual([]);
});
