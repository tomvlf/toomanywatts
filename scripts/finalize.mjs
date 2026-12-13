// SPDX-License-Identifier: Apache-2.0
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { createHash } from 'node:crypto';

// Kit's bootstrap needs document.currentScript, so keep a classic external script.
const base = process.env.TMW_BASE ?? '';
const hashes = [];
const workerPath = 'build/service-worker.js';
let worker = readFileSync(workerPath, 'utf8');
for (const page of ['200', 'privacy']) {
	const path = `build/${page}.html`;
	const html = readFileSync(path, 'utf8').replace(/<script>([\s\S]*?)<\/script>/g, (_, code) => {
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
// img-src admits the one opt-in tile host from the app-shell basemap provider list.
const csp = `default-src 'self'; script-src 'self' ${hashes.join(' ')}; img-src 'self' https://tile.openstreetmap.org; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'`;
writeFileSync('build/.csp.conf', `add_header Content-Security-Policy "${csp}" always;\n`);
const bytes = readdirSync('build', { recursive: true })
	.filter((file) => file.endsWith('.js'))
	.reduce((sum, file) => sum + gzipSync(readFileSync(`build/${file}`)).length, 0);
// Reported for information only; there is no JS size budget.
console.log(`All JS: ${bytes} bytes gzip`);
