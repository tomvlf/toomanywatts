// SPDX-License-Identifier: Apache-2.0
import { readdirSync, readFileSync } from 'node:fs';
import { resolve, dirname, relative } from 'node:path';
export const root = 'src/lib/contexts';
export const contexts = readdirSync(root);
export const files = readdirSync('src', { recursive: true, encoding: 'utf8' })
	.filter((path) => /\.(ts|svelte|js)$/.test(path) && !path.endsWith('.test.ts'))
	.map((path) => {
		// Forward slashes on every OS, so the path rules also hold on Windows.
		const file = `src/${path}`.replaceAll('\\', '/');
		const source = readFileSync(file, 'utf8');
		// Comments can mention a module or a browser API without using it ("from `from`").
		const code = source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
		const imports = Array.from(
			code.matchAll(
				/(?:(?<!['"`])\bfrom\s*|\bimport\s*(?:\(\s*)?|\brequire\s*\(\s*)['"`]([^'"`]+)['"`]/g
			),
			(match) => {
				const spec = match[1].replace(/^(\$|#)lib\//, 'src/lib/');
				return spec.startsWith('.')
					? relative('.', resolve(dirname(file), spec)).replaceAll('\\', '/')
					: spec;
			}
		);
		return { file, source, code, imports };
	});
