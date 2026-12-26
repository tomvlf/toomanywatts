// SPDX-License-Identifier: Apache-2.0
/**
 * @file Lets a script use a file of the app.
 */

import { fileURLToPath } from 'node:url';
import { runnerImport } from 'vite';

/** The folder with the app's shared code. */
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
