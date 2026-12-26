// SPDX-License-Identifier: Apache-2.0
/**
 * @file Notes which programs of others end up in the app, so that none misses its license.
 */

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

/** Read by scripts/finalize.mjs to check the credits.json libraries against what ships. */
export const BUNDLED_PACKAGES = '.svelte-kit/output/bundled-packages.json';

/** @typedef {{ name: string, version: string }} BundledPackage */

/** One list for the whole build: the client, its workers and the service worker add to it. */
/** @type {Map<string, BundledPackage>} */
const found = new Map();

/**
 * The package that owns a bundled module: the nearest package.json that has a name.
 * @param {string} id
 * @param {Map<string, BundledPackage | null>} cache
 * @returns {BundledPackage | null}
 */
function owner(id, cache) {
	const dir = dirname(id.split('?')[0]);
	if (!dir.includes('node_modules') || dir === dirname(dir)) return null;
	const cached = cache.get(dir);
	if (cached !== undefined) return cached;
	const manifest = join(dir, 'package.json');
	const data = existsSync(manifest) ? JSON.parse(readFileSync(manifest, 'utf8')) : {};
	const pkg = data.name ? { name: data.name, version: data.version } : owner(dir, cache);
	cache.set(dir, pkg);
	return pkg;
}

/**
 * Record every npm package whose code ends up in a browser bundle. Vite's own `build.license`
 * covers only the main client bundle, not the codec workers or the service worker, which
 * ship fit-file-parser, xmldom, fflate and Workbox. Server (prerender) output never ships.
 * @returns {import('vite').Plugin}
 */
export function bundledPackages() {
	/** @type {Map<string, BundledPackage | null>} */
	const cache = new Map();
	return {
		name: 'tmw:bundled-packages',
		apply: 'build',
		/**
		 * Called by the build when the files are ready: notes which outside packages ended up in them.
		 */
		generateBundle(_, bundle) {
			if (this.environment?.config.consumer === 'server') return;
			for (const chunk of Object.values(bundle)) {
				if (chunk.type !== 'chunk') continue;
				for (const id of chunk.moduleIds) {
					if (id.startsWith('\0') || !id.includes('node_modules')) continue;
					const pkg = owner(id, cache);
					if (pkg) found.set(`${pkg.name}@${pkg.version}`, pkg);
				}
			}
			const packages = [...found.values()].sort((a, b) => a.name.localeCompare(b.name));
			mkdirSync(dirname(BUNDLED_PACKAGES), { recursive: true });
			writeFileSync(BUNDLED_PACKAGES, JSON.stringify(packages, null, '\t'));
		}
	};
}
