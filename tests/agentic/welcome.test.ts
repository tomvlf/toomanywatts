// SPDX-License-Identifier: Apache-2.0
import { existsSync, readFileSync } from 'node:fs';
import { expect, it } from 'vitest';

/** Every generated welcome page: the English original and the French and Dutch copies. */
const PAGES = ['static/welcome.html', 'static/welcome/fr/index.html', 'static/welcome/nl/index.html'];

it('the welcome pages keep to the CSP: no inline script or style, nothing from elsewhere', () => {
	for (const page of PAGES) {
		const html = readFileSync(page, 'utf8');
		expect(html, page).not.toMatch(/<style|\sstyle=|\son\w+=|<script(?![^>]*\ssrc=)/);
		const loaded = [...html.matchAll(/\s(?:src|srcset)="([^"]+)"|<link\s[^>]*?href="([^"]+)"/g)]
			.map((match) => match[1] ?? match[2]!)
			// Absolute addresses name pages or the share image, not files under static/.
			.filter((url) => !url.startsWith('http'));
		expect(loaded.length, page).toBeGreaterThan(8);
		for (const url of loaded) {
			const file = url.startsWith('/') ? `static${url}` : `static/${url}`;
			expect(existsSync(file), `${page}: ${url}`).toBe(true);
		}
	}
});

it('every welcome page names its language and links its alternatives', () => {
	for (const [page, lang] of [
		['static/welcome.html', 'en'],
		['static/welcome/fr/index.html', 'fr'],
		['static/welcome/nl/index.html', 'nl']
	] as const) {
		const html = readFileSync(page, 'utf8');
		expect(html, page).toContain(`<html lang="${lang}">`);
		for (const alternate of ['en', 'fr', 'nl', 'x-default'])
			expect(html, page).toContain(`hreflang="${alternate}"`);
		expect(html, page).toContain('aria-current="true"');
	}
});
