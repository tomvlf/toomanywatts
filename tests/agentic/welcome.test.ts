// SPDX-License-Identifier: Apache-2.0
import { existsSync, readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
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

it('the welcome page counts what the app holds', () => {
	const climbs = JSON.parse(readFileSync('static/climbs/manifest.json', 'utf8')) as {
		count: number;
		packs: unknown[];
	};
	expect(html).toContain(`${climbs.count.toLocaleString('en-US')} named climbs in nine countries`);
	expect(climbs.packs).toHaveLength(9);
	const workouts = JSON.parse(
		gunzipSync(readFileSync('static/workouts/index.json.gz')).toString()
	) as { sport: string; outline: string }[];
	const different = (sport: string) =>
		new Set(workouts.filter((row) => row.sport === sport).map((row) => row.outline)).size;
	expect(different('ride') + different('run')).toBeGreaterThan(3400);
	expect(html).toContain(`Many running workouts: there are ${different('run')}<`);
});
