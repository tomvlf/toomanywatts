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
/** Clean-room debt kept from the AGPL/GPL era until the ported logic is reimplemented. */
const KNOWN_NON_PERMISSIVE = new Set(['GPL-3.0-only', 'AGPL-3.0-only']);
const SPDX_IDS =
	/\b(Apache-2\.0|MIT|ISC|BSD-[23]-Clause|MPL-2\.0|0BSD|Unlicense|GPL-[23]\.0-only|AGPL-3\.0-only|GPL-[23]\.0|AGPL-3\.0|LGPL-[23]\.0)\b/g;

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

it('THIRD-PARTY.md exists and records only permissive or known-debt SPDX ids', () => {
	const thirdParty = readFileSync('THIRD-PARTY.md', 'utf8');
	expect(thirdParty).toContain('Apache-2.0');
	const ids = Array.from(new Set(thirdParty.match(SPDX_IDS) ?? []));
	const unknown = ids.filter((id) => !PERMISSIVE.has(id) && !KNOWN_NON_PERMISSIVE.has(id));
	expect(unknown, 'new external sources must use a permissive SPDX id').toEqual([]);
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
	const allowed = new Set(['MIT', 'BSD-2-Clause', 'BSD-3-Clause', 'Apache-2.0', 'ISC', 'OFL-1.1']);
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
