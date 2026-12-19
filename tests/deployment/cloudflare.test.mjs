// SPDX-License-Identifier: Apache-2.0
import { strict as assert } from 'node:assert';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import config from '../../cloudflare.config.ts';

/** @param {string} file */
const read = (file) => readFileSync(`build/${file}`, 'utf8');

test('Cloudflare serves the same CSP as nginx for both built pages', () => {
	const nginx = read('.csp.conf').match(/^add_header Content-Security-Policy "(.*)" always;\n$/);
	assert.ok(nginx);
	const headers = read('_headers');
	assert.ok(headers.includes(`  Content-Security-Policy: ${nginx[1]}\n`));
	for (const page of ['index', 'privacy']) {
		const html = read(`${page}.html`);
		const bootstrap = html.match(/src="[^"]*\/(bootstrap-[^"]+\.js)" integrity="sha256-([^"]+)"/);
		assert.ok(bootstrap, `missing ${page} bootstrap`);
		const hash = createHash('sha256').update(read(bootstrap[1])).digest('base64');
		assert.equal(bootstrap[2], hash);
		assert.ok(nginx[1].includes(`'sha256-${hash}'`));
	}
});

test('Cloudflare gets security and immutable-cache headers without exposing nginx configuration', () => {
	const headers = read('_headers');
	assert.match(headers, /^\/\*\n/m);
	assert.match(headers, /^ {2}X-Content-Type-Options: nosniff$/m);
	assert.match(headers, /^ {2}Referrer-Policy: no-referrer$/m);
	assert.match(
		headers,
		/^ {2}Permissions-Policy: bluetooth=\(self\), serial=\(self\), geolocation=\(self\)$/m
	);
	assert.match(
		headers,
		/^\/_app\/immutable\/\*\n {2}Cache-Control: public, max-age=31536000, immutable$/m
	);
	assert.match(read('.assetsignore'), /^\.csp\.conf$/m);
});

test('Cloudflare deployment disables preview endpoints and clears old NEL policies', () => {
	assert.equal(config.worker.workersDev, false);
	assert.equal(config.worker.previewUrls, false);
	assert.match(read('_headers'), /^ {2}NEL: \{"max_age":0\}$/m);
});
