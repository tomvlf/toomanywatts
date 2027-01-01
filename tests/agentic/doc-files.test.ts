// SPDX-License-Identifier: Apache-2.0
// The documents that explain the app as it is now may only name files that exist. Plans, proposals
// and SCAFFOLD.md tell about another moment and are left out.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';

/** The files of the repository: one that only the build makes is missing for everybody else. */
const files = execFileSync('git', ['ls-files', '--cached', '--others', '--exclude-standard'], {
	encoding: 'utf8',
	maxBuffer: 64 * 1024 * 1024
})
	.split('\n')
	.filter((name) => name && !name.startsWith('android/app/src/main/assets/'))
	.map((name) => `/${name}`);

it('names only files that exist', () => {
	const documents = [
		...files
			.filter((path) => /^\/src\/.*\/(CONTEXT|REFERENCE)\.md$/.test(path))
			.map((path) => path.slice(1)),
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
