// SPDX-License-Identifier: Apache-2.0
/**
 * @file Tells which part of the app a task belongs to. It compares the words of the task with the words
 * that each part listed.
 */

import { readdirSync, readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
/** The folder with the list of words of each part. */
const root = '.github/agents/routes';
/** The parts with their words. */
export const routes = Object.fromEntries(
	readdirSync(root)
		.filter((file) => file.endsWith('.json'))
		.sort()
		.map((file) => [file.slice(0, -5), JSON.parse(readFileSync(`${root}/${file}`, 'utf8'))])
);
/** @param {string} task */
export function route(task) {
	const words = task.toLowerCase().match(/[a-z0-9-]+/g) ?? [];
	return Object.entries(routes)
		.map(([name, terms]) => ({
			name,
			score: words.filter(
				(word) => word === name || terms.includes(word) || terms.includes(word.replace(/s$/, ''))
			).length
		}))
		.filter((row) => row.score)
		.sort((a, b) => b.score - a.score)
		.map((row) => row.name);
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
	const matches = route(process.argv.slice(2).join(' '));
	if (!matches.length) throw Error('No context matched. Consult AGENTS.md.');
	for (const name of matches) console.log(`src/lib/contexts/${name}/CONTEXT.md`);
}
