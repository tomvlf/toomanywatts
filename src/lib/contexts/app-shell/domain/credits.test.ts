// SPDX-License-Identifier: Apache-2.0
import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CREDITS } from './credits';

const SPDX = /^(Apache-2\.0|MIT|ISC|BSD-[23]-Clause|ODbL-1\.0|GPL-3\.0-only|AGPL-3\.0-only)$/;
/** The Open Font License covers typefaces only (THIRD-PARTY.md, Fonts). */
const FONT = /^@fontsource(-variable)?\//;
const pkg: { license: string; dependencies: Record<string, string> } = JSON.parse(
	readFileSync('package.json', 'utf8')
);

describe('credits', () => {
	it('names the app license the repository declares', () => {
		expect(CREDITS.app.license).toBe(pkg.license);
	});

	it('lists every runtime dependency among the bundled libraries', () => {
		const listed = new Set(CREDITS.libraries.map((library) => library.name));
		expect(Object.keys(pkg.dependencies).filter((name) => !listed.has(name))).toEqual([]);
	});

	it('gives every entry a known SPDX id and an https link', () => {
		for (const entry of [...CREDITS.data, ...CREDITS.ported, ...CREDITS.libraries]) {
			if (FONT.test(entry.name)) expect(entry.license, entry.name).toBe('OFL-1.1');
			else expect(entry.license, entry.name).toMatch(SPDX);
			expect(entry.url, entry.name).toMatch(/^https:\/\//);
		}
	});

	it('reproduces each permissive ported license and links the copyleft ones', () => {
		for (const entry of CREDITS.ported) {
			if (entry.text) {
				const text = readFileSync(entry.text, 'utf8');
				expect(text, entry.name).toContain(`${entry.license} License`);
			} else {
				expect(entry.license, entry.name).toMatch(/GPL/);
				expect(entry.licenseUrl, entry.name).toMatch(/^https:\/\/www\.gnu\.org\/licenses\//);
			}
		}
	});

	it('keeps every recorded ported source in THIRD-PARTY.md', () => {
		const records =
			readFileSync('THIRD-PARTY.md', 'utf8') +
			readFileSync('src/lib/contexts/coaching/THIRD-PARTY.md', 'utf8');
		for (const entry of [...CREDITS.data, ...CREDITS.ported]) {
			const repository = entry.url.replace(/\/tree\/.*$/, '');
			if (entry.name === 'OpenStreetMap') continue;
			expect(records, entry.name).toContain(repository);
		}
	});

	it('points at notices that exist', () => {
		for (const entry of CREDITS.data)
			if (entry.notice) expect(existsSync(entry.notice), entry.name).toBe(true);
	});
});
