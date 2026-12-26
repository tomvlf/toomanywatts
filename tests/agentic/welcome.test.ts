// SPDX-License-Identifier: Apache-2.0
import { existsSync, readFileSync } from 'node:fs';
import { expect, it } from 'vitest';

const html = readFileSync('static/welcome.html', 'utf8');

it('the welcome page keeps to the CSP: no inline script or style, nothing from elsewhere', () => {
	expect(html).not.toMatch(/<style|\sstyle=|\son\w+=|<script(?![^>]*\ssrc=)/);
	const loaded = [...html.matchAll(/\s(?:src|srcset)="([^"]+)"|<link\s[^>]*?href="([^"]+)"/g)]
		.map((match) => match[1] ?? match[2]!)
		.filter((url) => url !== 'https://toomanywatts.eu/welcome');
	expect(loaded.length).toBeGreaterThan(8);
	for (const url of loaded) expect(existsSync(`static/${url}`), url).toBe(true);
});
