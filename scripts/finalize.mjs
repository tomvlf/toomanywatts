// SPDX-License-Identifier: Apache-2.0
import { readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { createHash } from 'node:crypto';
import { BUNDLED_PACKAGES } from './bundled-packages.mjs';
import { isFirstVisit } from './first-visit.mjs';
import { bundle } from './welcome-land.mjs';
import { LOCALES as WELCOME_LOCALES, renderLocale } from './welcome-i18n.mjs';

// licenses.txt must carry the license of every package that ships, and nothing stale.
const shipped = new Set(JSON.parse(readFileSync(BUNDLED_PACKAGES, 'utf8')).map((pkg) => pkg.name));
const credited = new Set(
	JSON.parse(readFileSync('src/lib/contexts/app-shell/domain/credits.json', 'utf8')).libraries.map(
		(library) => library.name
	)
);
const uncredited = [...shipped].filter((name) => !credited.has(name));
const unshipped = [...credited].filter((name) => !shipped.has(name));
if (uncredited.length || unshipped.length)
	throw Error(
		`credits.json libraries differ from the bundle. Add: ${uncredited.join(', ') || 'none'}. ` +
			`Remove: ${unshipped.join(', ') || 'none'}. Then run npm run licenses.`
	);

// The welcome page's script is generated and committed; refuse a stale copy, as with credits.json.
if (readFileSync('static/welcome-assets/land.js', 'utf8') !== bundle())
	throw Error('static/welcome-assets/land.js is stale: run npm run welcome-land.');

// The welcome page in every language is generated and committed too; refuse stale copies.
for (const locale of WELCOME_LOCALES) {
	if (readFileSync(locale.out, 'utf8') !== renderLocale(locale.code))
		throw Error(`${locale.out} is stale: run npm run welcome-i18n.`);
}

// Kit's bootstrap needs document.currentScript, so keep a classic external script.
const base = process.env.TMW_BASE ?? '';
const hashes = [];
const workerPath = 'build/service-worker.js';
let worker = readFileSync(workerPath, 'utf8');
for (const page of ['200', 'privacy']) {
	const path = `build/${page}.html`;
	const html = readFileSync(path, 'utf8').replace(/<script>([\s\S]*?)<\/script>/g, (_, kit) => {
		// A first visit starts at the welcome page. The check is part of the app's bootstrap, which
		// the service worker keeps: a request of its own would hold up an installed app.
		const code =
			page === '200'
				? `${isFirstVisit}\nif (isFirstVisit('${base}/')) location.replace('${base}/welcome');\nelse {${kit}}`
				: kit;
		const digest = createHash('sha256').update(code).digest();
		const hash = digest.toString('base64');
		const filename = `bootstrap-${page}.${digest.toString('hex').slice(0, 16)}.js`;
		const marker = `__TMW_BOOTSTRAP_${page}__`;
		if (!worker.includes(marker)) throw Error(`Missing precache marker: ${marker}`);
		worker = worker.replaceAll(marker, filename);
		hashes.push(`'sha256-${hash}'`);
		writeFileSync(`build/${filename}`, code);
		return `<script src="${base}/${filename}" integrity="sha256-${hash}"></script>`;
	});
	if (/<script(?![^>]*src=)/.test(html) || !html.includes(`bootstrap-${page}.`))
		throw Error(`Unexpected bootstrap: ${path}`);
	writeFileSync(path, html);
	if (page === '200') writeFileSync('build/index.html', html);
}
writeFileSync(workerPath, worker);
// img-src admits the one opt-in tile host from the app-shell basemap provider list. connect-src
// admits the same host for the service worker's tile cache, plus Intervals.icu for the athlete's
// chosen uploads and imports, plus api.mistral.ai for explicit AI requests.
// tests/agentic/csp.test.ts keeps both lists in step with the code.
const tiles = 'https://tile.openstreetmap.org';
const intervals = 'https://intervals.icu';
const mistral = 'https://api.mistral.ai';
const csp = `default-src 'self'; script-src 'self' ${hashes.join(' ')}; img-src 'self' ${tiles}; connect-src 'self' ${tiles} ${intervals} ${mistral}; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'`;
writeFileSync('build/.csp.conf', `add_header Content-Security-Policy "${csp}" always;\n`);
writeFileSync(
	'build/_headers',
	`/*\n  Content-Security-Policy: ${csp}\n  X-Content-Type-Options: nosniff\n  Strict-Transport-Security: max-age=31536000\n  Referrer-Policy: no-referrer\n  Permissions-Policy: bluetooth=(self), serial=(self), geolocation=(self)\n  NEL: {"max_age":0}\n\n/_app/immutable/*\n  Cache-Control: public, max-age=31536000, immutable\n`
);
writeFileSync('build/.assetsignore', '.csp.conf\n');

// Defense-in-depth: embed the CSP as a meta tag too, so a static host that
// ignores _headers/.csp.conf still enforces a baseline policy. The CSP spec
// ignores frame-ancestors, base-uri, form-action, report-uri and sandbox when
// delivered via meta, so those directives stay header-only.
const metaCsp = csp
	.split(';')
	.map((directive) => directive.trim())
	.filter(
		(directive) =>
			directive && !/^(frame-ancestors|base-uri|form-action|report-uri|sandbox)\b/.test(directive)
	)
	.join('; ');
for (const page of ['200', 'privacy', 'index', 'welcome', 'welcome/fr/index', 'welcome/nl/index']) {
	const path = `build/${page}.html`;
	writeFileSync(
		path,
		readFileSync(path, 'utf8').replace(
			/<head>/,
			`<head>\n\t<meta http-equiv="Content-Security-Policy" content="${metaCsp}">`
		)
	);
}

// The worker answers navigations with its precached pages, so their revisions must follow the
// finished files: Vite counted them before the bootstrap and the policy above were written.
worker = readFileSync(workerPath, 'utf8');
for (const [entry, page] of [
	['200.html', '200'],
	['privacy', 'privacy']
]) {
	const revision = createHash('sha256')
		.update(readFileSync(`build/${page}.html`))
		.digest('hex');
	const listed = new RegExp(
		`(url:\\s*([\`"'])${entry}\\2,\\s*revision:\\s*([\`"']))[^\`"']*(?=\\3)`,
		'g'
	);
	if (worker.match(listed)?.length !== 1) throw Error(`Missing precache revision: ${entry}`);
	worker = worker.replace(listed, `$1${revision.slice(0, 32)}`);
}
writeFileSync(workerPath, worker);

// On an error page Kit asks this file whether a newer version is out, and then loads the address
// again. The service worker answers with the installed version until the rider applies the update,
// so an address that version does not know would reload for ever. Updates go by the worker alone.
rmSync('build/_app/version.json');

const bytes = readdirSync('build', { recursive: true })
	.filter((file) => file.endsWith('.js'))
	.reduce((sum, file) => sum + gzipSync(readFileSync(`build/${file}`)).length, 0);
// Reported for information only; there is no JS size budget.
console.log(`All JS: ${bytes} bytes gzip`);
