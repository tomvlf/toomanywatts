// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { files, root } from './files';
import { isCredentialField } from '../../src/lib/contexts/persistence/domain/backup-codec';

/**
 * R1/R2 proof (proposals/intervals-oauth-connect README §6, threat T7): the Intervals.icu
 * credential lives in localStorage under `tmw.intervals.connection`, so it is outside the
 * IndexedDB databases backups read; the backup path never touches web storage; and the
 * backup codec omits credential-shaped fields on export and refuses them on import.
 */

/** Strips comments, which may mention a key or API without using it. */
const code = (file: string) =>
	readFileSync(file, 'utf8')
		.replace(/\/\*[\s\S]*?\*\//g, '')
		.replace(/^\s*\/\/.*$/gm, '');

/** The files that write a backup, read one back, or define what a backup holds. */
const BACKUP_PATH = [
	'src/lib/contexts/persistence/infrastructure/backup.ts',
	'src/lib/contexts/persistence/infrastructure/restore.ts',
	'src/lib/contexts/persistence/infrastructure/snapshot-data.ts',
	'src/lib/contexts/persistence/infrastructure/codec.ts',
	'src/lib/contexts/persistence/domain/backup-codec.ts',
	'src/lib/contexts/persistence/domain/model.ts',
	'src/lib/formats/backup.ts'
];
/** The codec worker itself, which enforces the credential-field net. */
const CODEC_WORKER = 'src/lib/contexts/persistence/infrastructure/workers/backup.codec.worker.ts';

it('lets only the integrations context touch the tmw.intervals keys', () => {
	const violations: string[] = [];
	for (const { file, code: source } of files) {
		if (/tmw\.intervals/.test(source) && !file.startsWith(`${root}/integrations/`))
			violations.push(file);
	}
	expect(violations).toEqual([]);
});

it('keeps the backup and restore path away from web storage and credential fields', () => {
	const violations: string[] = [];
	for (const file of [...BACKUP_PATH, CODEC_WORKER]) {
		const source = code(file);
		// The codec and its worker enforce the credential-field net, so they may name it.
		const enforcer = file.endsWith('backup-codec.ts') || file.endsWith('backup.codec.worker.ts');
		const banned = enforcer
			? /tmw\.intervals|localStorage|sessionStorage/i
			: /tmw\.intervals|localStorage|sessionStorage|credential|accessToken|access_token|apiKey|api_key/i;
		if (banned.test(source)) violations.push(file);
	}
	expect(violations).toEqual([]);
});

it('strips the intervals credential field names in the backup codec', () => {
	// The stored OAuth credential is { kind: 'oauth', accessToken } and the API-key one
	// { kind: 'apiKey', key }; the codec net must catch both secret field names.
	for (const field of ['accessToken', 'access_token', 'apiKey', 'Authorization'])
		expect(isCredentialField(field), `${field} must be stripped from backups`).toBe(true);
	// And the worker must apply the net on both paths: omit on export, refuse on import.
	const worker = code(CODEC_WORKER);
	expect(worker.match(/isCredentialField/g)?.length).toBeGreaterThanOrEqual(2);
	expect(worker).toContain('prohibited credential field');
});

it('keeps connection data out of every backup store', () => {
	const model = code('src/lib/contexts/persistence/domain/model.ts');
	const stores: string[] = [];
	for (const list of ['aggregateStores', 'localOnlyStores']) {
		const body = model.match(new RegExp(`export const ${list} = \\[([\\s\\S]*?)\\] as const;`));
		expect(body, `${list} not found`).toBeTruthy();
		stores.push(...Array.from(body![1].matchAll(/'([^']+)'/g), (match) => match[1]));
	}
	expect(stores.length).toBeGreaterThan(0);
	expect(stores.filter((name) => /intervals|credential|connection|token|secret/i.test(name))).toEqual([]);
});
