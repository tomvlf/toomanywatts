// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import { err, ok } from '$lib/shared-kernel/types';
import { IMPORT_RULES } from '../../domain/history';
import { memoryImportState, memoryRemoteFtp, memoryWeightImport } from '../../domain/memory';
import { ForgetImports } from './ForgetImports';

const deps = () => ({
	state: memoryImportState({
		athleteId: 'i1',
		from: '2025-01-01',
		next: '2026-12-18',
		seen: ['a'],
		initial: false
	}),
	weightImport: memoryWeightImport({ athleteId: 'i1', connectedAt: 1 }),
	remoteFtp: memoryRemoteFtp({ athleteId: 'i1', watts: 250 })
});

it('starts the import over from its first day, and takes weight and FTP over again', () => {
	const stores = deps();
	expect(ForgetImports(stores)()).toEqual(ok(undefined));
	expect(stores.state.read()).toEqual(
		ok({
			athleteId: 'i1',
			from: '2025-01-01',
			next: '2025-01-01',
			seen: [],
			initial: true,
			rules: IMPORT_RULES
		})
	);
	expect(stores.weightImport.read()).toEqual(ok(null));
	expect(stores.remoteFtp.read()).toEqual(ok(null));
});

it('has nothing to start over without an import, and reports what cannot be forgotten', () => {
	const fresh = { ...deps(), state: memoryImportState() };
	expect(ForgetImports(fresh)()).toEqual(ok(undefined));
	expect(fresh.state.read()).toEqual(ok(null));
	const broken = { read: () => err('blocked'), write: () => err('blocked') };
	for (const part of ['state', 'weightImport', 'remoteFtp'])
		expect(ForgetImports({ ...deps(), [part]: broken })()).toEqual(err('blocked'));
	const full = { ...deps().state, write: () => err('full') };
	expect(ForgetImports({ ...deps(), state: full })()).toEqual(err('full'));
});
