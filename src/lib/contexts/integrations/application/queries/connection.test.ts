// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import { err, ok } from '$lib/shared-kernel/types';
import { memoryConnectionStore, memoryUploadLedger } from '../../domain/memory';
import { readIntervalsConnection, readUploadStatus } from './connection';

const stored = {
	athleteId: 'i1',
	athleteName: 'A',
	connectedAt: 1,
	keyHint: 'abcd',
	credential: { kind: 'apiKey', key: 'zabcd' } as const
};
const row = { activityId: 'a', athleteId: 'i1', remoteId: 'r', uploadedAt: 2 };

it('shows the link without its key', () => {
	expect(readIntervalsConnection(memoryConnectionStore(stored))()).toEqual(
		ok({ athleteId: 'i1', athleteName: 'A', connectedAt: 1, keyHint: 'abcd' })
	);
	expect(readIntervalsConnection(memoryConnectionStore())()).toEqual(ok(null));
	const broken = { ...memoryConnectionStore(), read: () => err('blocked') };
	expect(readIntervalsConnection(broken)()).toEqual(err('blocked'));
});

it('reports uploads to the connected athlete only', () => {
	const ledger = memoryUploadLedger([row, { ...row, activityId: 'b', athleteId: 'i2' }]);
	const status = readUploadStatus(memoryConnectionStore(stored), ledger);
	expect(status('a')).toEqual(ok(row));
	expect(status('b')).toEqual(ok(null));
	expect(readUploadStatus(memoryConnectionStore(), ledger)('a')).toEqual(ok(null));
	const broken = { ...memoryConnectionStore(), read: () => err('blocked') };
	expect(readUploadStatus(broken, ledger)('a')).toEqual(err('blocked'));
	const lost = { ...memoryUploadLedger(), list: () => err('corrupt') };
	expect(readUploadStatus(memoryConnectionStore(stored), lost)('a')).toEqual(err('corrupt'));
});
