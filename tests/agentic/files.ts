// SPDX-License-Identifier: Apache-2.0
import { readdirSync, readFileSync } from 'node:fs';
import { resolve, dirname, relative } from 'node:path';
export const root = 'src/lib/contexts';
export const contexts = readdirSync(root);
export const files = readdirSync('src', { recursive: true, encoding: 'utf8' })
	.filter((path) => /\.(ts|svelte|js)$/.test(path) && !path.endsWith('.test.ts'))
	.map((path) => {
		const file = `src/${path}`;
		const source = readFileSync(file, 'utf8');
		const imports = Array.from(
			source.matchAll(/(?:\bfrom\s*|\bimport\s*(?:\(\s*)?|\brequire\s*\(\s*)['"`]([^'"`]+)['"`]/g),
			(match) => {
				const spec = match[1].replace(/^(\$|#)lib\//, 'src/lib/');
				return spec.startsWith('.') ? relative('.', resolve(dirname(file), spec)) : spec;
			}
		);
		return { file, source, imports };
	});
