// SPDX-License-Identifier: Apache-2.0
import { fileURLToPath } from 'node:url';
import { runnerImport } from 'vite';

const lib = fileURLToPath(new URL('../../src/lib', import.meta.url));

/** Import a pure TypeScript module from src/lib with the $lib alias, without SvelteKit. */
export async function loadLib(path) {
	const { module } = await runnerImport(`${lib}/${path}`, {
		configFile: false,
		logLevel: 'silent',
		resolve: { alias: { $lib: lib } },
		oxc: { tsconfig: false }
	});
	return module;
}
