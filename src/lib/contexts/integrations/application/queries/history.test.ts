// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import { err, ok } from '$lib/shared-kernel/types';
import { memoryConnectionStore, memoryImportState } from '../../domain/ports';
import { readImportStatus } from './history';

const connection = { athleteId: 'i1', athleteName: null, connectedAt: 0, keyHint: 'k', credential: { kind: 'apiKey', key: 'k' } as const };
const state = { athleteId: 'i1', from: '2026-01-01', next: '2026-02-01', seen: [] };

it('reports the connected athlete’s import only', () => {
	const linked = memoryConnectionStore(connection);
	expect(readImportStatus(linked, memoryImportState(state))()).toEqual(
		ok({ from: '2026-01-01', through: '2026-01-31' })
	);
	expect(readImportStatus(linked, memoryImportState({ ...state, next: state.from }))()).toEqual(
		ok({ from: '2026-01-01', through: null })
	);
	expect(readImportStatus(linked, memoryImportState({ ...state, athleteId: 'i2' }))()).toEqual(
		ok(null)
	);
	expect(readImportStatus(memoryConnectionStore(), memoryImportState(state))()).toEqual(ok(null));
	const blocked = { ...memoryConnectionStore(), read: () => err('blocked') };
	expect(readImportStatus(blocked, memoryImportState())()).toEqual(err('blocked'));
	const corrupt = { ...memoryImportState(), read: () => err('corrupt') };
	expect(readImportStatus(linked, corrupt)()).toEqual(err('corrupt'));
});
