// SPDX-License-Identifier: Apache-2.0
/*
 * Which checks can a set of changed files break?
 *
 * Unit tests follow the imports, which Vitest does itself (`vitest related`). Browser tests cannot:
 * every page reaches nearly all code through the composition. So page code (routes and `ui`)
 * follows the imports up to the composition, to the specs that name the page's address, and all
 * other code follows the table in e2e/impact.json.
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';

/** @type {{ smoke: string[], notByPage: string[], everyPage: string[], code: Record<string, string[]> }} */
export const map = JSON.parse(readFileSync('e2e/impact.json', 'utf8'));

const posix = (/** @type {string} */ file) => file.replaceAll('\\', '/');
const list = (/** @type {string} */ root) =>
	readdirSync(root, { recursive: true, encoding: 'utf8' }).map((file) => `${root}/${posix(file)}`);
const sources = new Set(list('src'));
const browser = new Set(list('e2e').filter((file) => file.endsWith('.ts')));
const known = new Set([...sources, ...browser]);

/**
 * @param {string} from
 * @param {string} specifier
 */
function resolve(from, specifier) {
	const target = specifier.split('?')[0] ?? '';
	const base = target.startsWith('.')
		? posix(path.join(path.dirname(from), target))
		: target.replace(/^[$#]lib(?=\/)/, 'src/lib');
	return [base, `${base}.ts`, `${base}.js`, base.replace(/\.js$/, '.ts'), `${base}/index.ts`].find(
		(file) => known.has(file) && /\.\w+$/.test(file)
	);
}

/** @param {string} file */
function imports(file) {
	if (!/\.(ts|js|svelte)$/.test(file) || !existsSync(file)) return [];
	const found = readFileSync(file, 'utf8').matchAll(
		/(?:\bfrom\s*|\bimport\s*\(?\s*|\bnew URL\(\s*)['"`]([^'"`]+)['"`]/g
	);
	return [...found].flatMap((match) => resolve(file, match[1] ?? '') ?? []);
}

const isComposition = (/** @type {string} */ file) => /^src\/lib\/composition(\.ts$|\/)/.test(file);

/** Everything a file imports, itself included, without looking past the composition. */
function reach(/** @type {string} */ start) {
	const seen = new Set([start]);
	for (const file of seen)
		if (!isComposition(file)) for (const next of imports(file)) seen.add(next);
	return seen;
}

export const specs = [...browser]
	.filter((file) => file.endsWith('.spec.ts'))
	.map((file) => path.basename(file, '.spec.ts'))
	.sort();
const specFiles = new Map(specs.map((name) => [name, reach(`e2e/${name}.spec.ts`)]));

/** Each page with its address as a pattern: `activity/[id]` answers to `/activity/ride-1`. */
const pages = [...sources]
	.filter((file) => file.endsWith('/+page.svelte'))
	.map((file) => {
		const route = file.slice('src/routes'.length, -'/+page.svelte'.length) || '/';
		return {
			route,
			address: RegExp(`^${route.replace(/\[\w+\]/g, '[^/]+')}$`),
			files: reach(file)
		};
	});

/** The routes a spec, or a helper it uses, names as an address. */
export function routesOf(/** @type {string} */ spec) {
	const addresses = [...(specFiles.get(spec) ?? [])]
		.filter((file) => browser.has(file))
		.flatMap((file) => [...readFileSync(file, 'utf8').matchAll(/['"`](\/[^'"`\s]*)['"`]/g)])
		.map((match) => (match[1] ?? '').replace(/\$\{[^}]*\}/g, 'x').replace(/[?#].*$/, ''));
	return pages.filter((page) => addresses.some((at) => page.address.test(at))).map((p) => p.route);
}
const specRoutes = new Map(
	specs.map((name) => [name, map.notByPage.includes(name) ? [] : routesOf(name)])
);

const layout = reach('src/routes/+layout.svelte');
const isPageCode = (/** @type {string} */ file) =>
	/^src\/(routes|lib\/ui|lib\/contexts\/[^/]+\/ui)\//.test(file);
const isTest = (/** @type {string} */ file) => /\.test\.ts$/.test(file);

/** The browser specs one changed file can break. */
function specsFor(/** @type {string} */ file) {
	if (browser.has(file)) return specs.filter((name) => specFiles.get(name)?.has(file));
	if (map.everyPage.some((prefix) => file.startsWith(prefix))) return map.smoke;
	if (!file.startsWith('src/') || isTest(file) || /\.md$|\/contexts\/.*\/__fixtures__\//.test(file))
		return [];
	if (!isPageCode(file)) {
		const prefix = Object.keys(map.code)
			.filter((start) => file.startsWith(start))
			.sort((a, b) => b.length - a.length)[0];
		return prefix ? (map.code[prefix] ?? []) : map.smoke;
	}
	const routes = pages.filter((page) => page.files.has(file)).map((page) => page.route);
	const found = specs.filter((name) => specRoutes.get(name)?.some((at) => routes.includes(at)));
	// Drawn around every page, deleted, or on a page no spec opens: at least the app must still start.
	return layout.has(file) || !found.length ? [...found, ...map.smoke] : found;
}

/** Tests that read files from disk; the imports do not show what they depend on. */
const diskReaders = [...sources].filter(
	(file) => isTest(file) && /\bread(File|dir)Sync\b/.test(readFileSync(file, 'utf8'))
);

/** @param {string[]} changed repository paths, deleted files included */
export function plan(changed) {
	const present = changed.filter((file) => existsSync(file));
	const code = present.filter((file) => /\.(ts|js|mjs|svelte)$/.test(file));
	const wanted = new Set(changed.flatMap(specsFor));
	const allUnit = changed.some((file) =>
		/^(package-lock\.json|vite\.config\.ts|tsconfig\.json)$/.test(file)
	);
	const inSource = changed.some((file) => file.startsWith('src/'));
	return {
		types: changed.some((file) => /\.(ts|js|mjs|svelte)$|^package-lock\.json$/.test(file)),
		lint: code,
		allUnit,
		unit:
			allUnit || !inSource
				? []
				: [...new Set([...present.filter((f) => f.startsWith('src/')), ...diskReaders])],
		e2e: specs.filter((name) => wanted.has(name)),
		/** Only a production build shows these; CI runs those tests. */
		pwa: changed.some((file) =>
			/^(e2e-pwa\/|src\/service-worker\.ts|src\/app\.html|scripts\/finalize\.mjs|vite\.config\.ts|static\/)/.test(
				file
			)
		)
	};
}
