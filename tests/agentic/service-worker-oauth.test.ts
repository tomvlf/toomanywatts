// SPDX-License-Identifier: Apache-2.0
/**
 * @file Proves the service worker never caches the OAuth callback or exchange paths, so a
 * single-use authorization code can never enter a cache (proposals/intervals-oauth-connect,
 * threat T2). The worker is a CODEOWNERS file: this test guards it instead of editing it.
 */

import { expect, it } from 'vitest';
import { readFileSync } from 'node:fs';

const source = readFileSync('src/service-worker.ts', 'utf8');

it('keeps /api/ paths out of the navigation handler, so the exchange route is network-only', () => {
	// The navigation route matcher must exclude /api/ paths; the OAuth exchange lives there.
	expect(source).toMatch(/request\.mode === 'navigate'[\s\S]{0,200}?!url\.pathname\.startsWith\('\/api\/'\)/);
});

it('never caches a URL with a query string, so ?code&state cannot enter a cache', () => {
	// The only runtime asset cache requires an empty query string.
	expect(source).toMatch(/!url\.search/);
	// Precache lookups key on the pathname; the callback's query stays client-side.
	expect(source).toMatch(/matchPrecache\(url\.pathname\)/);
});

it('only caches build assets behind the allowed() gate, never app routes or API paths', () => {
	// The CACHE_ASSETS message handler may only store URLs that pass allowed(), which
	// requires same-origin immutable build assets with no query string.
	expect(source).toMatch(/if \(allowed\(url\) && !\(await caches\.match\(url\)\)\) await cache\.add\(url\)/);
	// No cache write anywhere targets the OAuth paths or the callback route.
	const writes = source.split('\n').filter((line) => /cache\.(put|add)\(/.test(line));
	expect(writes.length).toBeGreaterThan(0);
	for (const line of writes) {
		expect(line).not.toMatch(/intervals|callback|\/api\//);
	}
});
