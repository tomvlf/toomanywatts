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
/** Every license id, permissive or not. */
const SPDX_IDS =
	/\b(Apache-2\.0|MIT|ISC|BSD-[23]-Clause|MPL-2\.0|0BSD|Unlicense|(?:A|L)?GPL-[23](?:\.[01])?(?:-only|-or-later)?)\b/g;
/**
 * Sources that do not meet the policy and are not solved yet. Each stays named in THIRD-PARTY.md
 * with its exact version until its code is replaced or its makers agree. Add none.
 */
const OPEN = [
	{
		source: 'cagnulein/qdomyos-zwift',
		commit: 'd4a43ffccdb2069373fa2875ed6dd6339615ee8f',
		license: 'GPL-3.0-only',
		file: 'src/lib/contexts/devices/infrastructure/acl/fec.ts'
	}
];
/** The author's own earlier app, which the author may publish under any license. */
const OWN = {
	source: 'tomvlf/too-many-watts',
	commit: '9bf6f11137225389d60159fcc7fff9e82bbe52e3',
	license: 'AGPL-3.0-only'
};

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

it('THIRD-PARTY.md names every source that is not permissive, and no new one', () => {
	const thirdParty = readFileSync('THIRD-PARTY.md', 'utf8');
	const ids = new Set(thirdParty.match(SPDX_IDS) ?? []);
	expect(ids).toContain('Apache-2.0');
	expect([...ids].filter((id) => !PERMISSIVE.has(id)).sort()).toEqual(
		[OWN, ...OPEN].map(({ license }) => license).sort()
	);
	for (const { source, commit } of [OWN, ...OPEN]) {
		expect(thirdParty, source).toContain(`https://github.com/${source}`);
		expect(thirdParty, source).toContain(commit);
	}
});

it('code with an open license question says where it came from', () => {
	for (const { file } of OPEN) {
		const text = readFileSync(file, 'utf8');
		expect(text, file).toContain('THIRD-PARTY.md');
		expect(text, file).not.toMatch(/clean[- ]room/i);
	}
	expect(readFileSync('THIRD-PARTY.md', 'utf8')).toMatch(/fec\.ts` is not a clean-room/);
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

it('the license texts in the app hold no license that is not permissive', () => {
	for (const file of ['static/licenses.txt', 'LICENSE'])
		expect(readFileSync(file, 'utf8'), file).not.toMatch(
			/\b(?:A|L)?GPL-[23]|GNU (?:AFFERO |LESSER )?GENERAL PUBLIC/i
		);
});
