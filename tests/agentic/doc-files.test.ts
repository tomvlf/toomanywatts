// SPDX-License-Identifier: Apache-2.0
// The documents that explain the app as it is now may only name files that exist. Plans, proposals
// and SCAFFOLD.md tell about another moment and are left out.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, it } from 'vitest';

const list = (folder: string) =>
	readdirSync(folder, { recursive: true, encoding: 'utf8' }).map(
		(name) => `/${join(folder, name).replaceAll('\\', '/')}`
	);

it('names only files that exist', () => {
	const src = list('src');
	const files = [
		...src,
		...[
			'tests',
			'e2e',
			'e2e-pwa',
			'scripts',
			'docs',
			'static',
			'worker',
			'.github',
			'plans',
			'proposals'
		].flatMap(list),
		...readdirSync('.').map((name) => `/${name}`),
		...list('android/app/src/main/java')
	];
	const documents = [
		...src.filter((path) => /\/(CONTEXT|REFERENCE)\.md$/.test(path)).map((path) => path.slice(1)),
		'AGENTS.md',
		'docs/DESIGN.md',
		'docs/i18n.md',
		'docs/code-guide.md'
	];
	const missing = documents.flatMap((path) =>
		[
			...readFileSync(path, 'utf8').matchAll(
				/`((?:[\w@.[\]+-]+\/)*[\w[\]+-][\w.[\]+-]*\.(?:ts|js|mjs|svelte|md|css|java|json))`/g
			)
		]
			.map(([, name]) => name!)
			.filter((name) => !files.some((file) => file.endsWith(`/${name.replace(/^\.+\//, '')}`)))
			.map((name) => `${path}: ${name}`)
	);
	expect(missing).toEqual([]);
});
