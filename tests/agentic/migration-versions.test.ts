// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';

/**
 * The IndexedDB version is the highest declared migration version; eligibility is
 * `version > from` and files already recorded in the migrations store are skipped by
 * name. A duplicate declared version would hold VERSION still and silently skip a
 * future file on devices already at that version, so versions must be unique.
 */
const dir = 'src/lib/contexts/persistence/migrations';
const migrations = readdirSync(dir)
	.filter((name) => name.endsWith('.ts'))
	.map((name) => {
		const source = readFileSync(`${dir}/${name}`, 'utf8');
		const declared = source.match(/export const version = (\d+);/);
		return { name, version: declared ? Number(declared[1]) : null };
	});

it('declares a unique IndexedDB version in every versioned migration', () => {
	const seen = new Map<number, string>();
	for (const migration of migrations) {
		if (migration.version === null) continue;
		const other = seen.get(migration.version);
		expect(
			other,
			`${migration.name} declares version ${migration.version}, already used by ${other}`
		).toBeUndefined();
		seen.set(migration.version, migration.name);
	}
	expect(seen.size).toBeGreaterThan(0);
});

it('leaves only the v8 baseline migrations unversioned', () => {
	for (const migration of migrations)
		if (migration.version === null) expect(migration.name).toMatch(/-001\.ts$/);
});
