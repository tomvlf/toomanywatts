// SPDX-License-Identifier: Apache-2.0
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { LICENSES_FILE, licensesText } from '../../scripts/build-licenses.mjs';

/** File types that can hold comments; JSON is covered by the package.json field instead. */
const HEADERED = /\.(ts|js|mjs|svelte|css|html|sh)$/;
const DIRECTORIES = ['src', 'tests', 'e2e', 'e2e-pwa', 'scripts'];
/** Permissive external licenses allowed in THIRD-PARTY.md. */
const PERMISSIVE = new Set([
	'Apache-2.0',
	'MIT',
	'ISC',
	'BSD-2-Clause',
	'BSD-3-Clause',
	'MPL-2.0',
	'0BSD',
	'Unlicense'
]);
const SPDX_IDS =
	/\b(Apache-2\.0|MIT|ISC|BSD-[23]-Clause|MPL-2\.0|0BSD|Unlicense)\b/g;

function* walk(dir: string): Generator<string> {
	for (const entry of readdirSync(dir, { withFileTypes: true })) {
		const path = join(dir, entry.name);
		if (entry.isDirectory()) yield* walk(path);
		else yield path;
	}
}

it('LICENSE is the Apache License 2.0 text', () => {
	const license = readFileSync('LICENSE', 'utf8');
	expect(license).toContain('Apache License');
	expect(license).toContain('Version 2.0');
	expect(license).toContain('APPENDIX: How to apply the Apache License to your work');
	expect(license).not.toMatch(/AFFERO|GNU GENERAL PUBLIC/);
});

it('package.json declares Apache-2.0', () => {
	expect(JSON.parse(readFileSync('package.json', 'utf8')).license).toBe('Apache-2.0');
});

it('every source file carries an Apache-2.0 SPDX header', () => {
	const missing: string[] = [];
	for (const dir of DIRECTORIES) {
		for (const file of walk(dir)) {
			if (!HEADERED.test(file)) continue;
			if (!readFileSync(file, 'utf8').includes('SPDX-License-Identifier: Apache-2.0')) {
				missing.push(file);
			}
		}
	}
	expect(missing, missing.join('\n')).toEqual([]);
});

it('THIRD-PARTY.md exists and records only permissive SPDX ids', () => {
	const thirdParty = readFileSync('THIRD-PARTY.md', 'utf8');
	expect(thirdParty).toContain('Apache-2.0');
	const ids = Array.from(new Set(thirdParty.match(SPDX_IDS) ?? []));
	const unknown = ids.filter((id) => !PERMISSIVE.has(id));
	expect(unknown, 'external sources must use a permissive SPDX id').toEqual([]);
	expect(ids.length).toBeGreaterThan(0);
});

it('every named-climb source pack declares an approved data licence', () => {
	const directory = 'src/lib/contexts/analysis/data/climbs';
	const allowed = new Set(['CC-BY-4.0', 'ODbL-1.0', 'CC0-1.0']);
	const files = readdirSync(directory).filter((file) => /^[a-z]{2}\.json$/.test(file));
	expect(files.length).toBeGreaterThan(0);
	for (const file of files) {
		const entries = JSON.parse(readFileSync(join(directory, file), 'utf8')) as {
			id?: string;
			country?: string;
			licence?: string;
		}[];
		for (const [index, entry] of entries.entries()) {
			expect(entry.id, `${file} row ${index + 1}`).toBeTruthy();
			expect(entry.country, `${file} row ${index + 1}`).toBe(file.slice(0, 2).toUpperCase());
			expect(allowed.has(entry.licence ?? ''), `${file} row ${index + 1}`).toBe(true);
		}
	}
});

it('allows only explicitly approved permissive licenses for runtime dependencies', () => {
	const lock: {
		packages: Record<string, { dev?: boolean; license?: string }>;
	} = JSON.parse(readFileSync(new URL('../../package-lock.json', import.meta.url), 'utf8'));
	const allowed = new Set(['MIT', 'BSD-2-Clause', 'BSD-3-Clause', 'Apache-2.0', 'ISC']);
	const violations = Object.entries(lock.packages)
		.filter(([path, entry]) => path && !entry.dev && !allowed.has(entry.license ?? ''))
		.map(([path, entry]) => `${path}: ${entry.license ?? 'missing license'}`);
	expect(violations).toEqual([]);
});

it('ships an up-to-date licenses.txt for Licenses & credits in Settings', () => {
	const shipped = readFileSync(LICENSES_FILE, 'utf8').replace(/\r\n/g, '\n');
	expect(shipped === licensesText(), 'run npm run licenses and commit static/licenses.txt').toBe(
		true
	);
});

it('Android bundled licenses.txt matches the web build', () => {
	const android = 'android/app/src/main/assets/public/licenses.txt';
	let shipped: string;
	try {
		shipped = readFileSync(android, 'utf8').replace(/\r\n/g, '\n');
	} catch {
		// The Android assets are a Capacitor build artifact; absence is fine until the first sync.
		return;
	}
	const web = readFileSync(LICENSES_FILE, 'utf8').replace(/\r\n/g, '\n');
	// The build script prefixes a BOM for browser UTF-8 detection; file copies may drop it.
	const stripBom = (text: string) => text.replace(/^\uFEFF/, '');
	expect(
		stripBom(shipped) === stripBom(web),
		'Android licenses.txt is stale: run npm run android:sync or copy static/licenses.txt'
	).toBe(true);
});

it('no shipped file references a copyleft licence', () => {
	// Match SPDX copyleft identifiers and specific copyleft repo/commit references,
	// not the word "copyleft" used in prose descriptions.
	const COPYLEFT =
		/\b(AGPL-3\.0|LGPL-[23]\.0|GPL-[23]\.0|GNU AFFERO GENERAL PUBLIC|GNU LESSER GENERAL PUBLIC|GNU GENERAL PUBLIC|qdomyos-zwift|cagnulein\/qdomyos|9bf6f11137225389d60159fcc7fff9e82bbe52e3|d4a43ffccdb2069373fa2875ed6dd6339615ee8f)\b/i;
	const SHIPPED = ['static/licenses.txt', 'THIRD-PARTY.md', 'LICENSE', 'README.md'];
	const violations: string[] = [];
	for (const file of SHIPPED) {
		let text: string;
		try {
			text = readFileSync(file, 'utf8');
		} catch {
			continue;
		}
		const match = text.match(COPYLEFT);
		if (match) violations.push(`${file}: found "${match[0]}"`);
	}
	// Also scan the Android bundled copy when present.
	try {
		const android = readFileSync('android/app/src/main/assets/public/licenses.txt', 'utf8');
		const match = android.match(COPYLEFT);
		if (match) violations.push(`android licenses.txt: found "${match[0]}"`);
	} catch {
		// Not synced yet; the match test above covers it.
	}
	expect(violations, violations.join('\n')).toEqual([]);
});
