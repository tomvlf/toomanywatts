// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import { err, ok } from '$lib/shared-kernel/types';
import { memoryConnectionStore, memoryImportState } from '../../domain/memory';
import { importMonths, readImportStatus } from './history';

const connection = {
	athleteId: 'i1',
	athleteName: null,
	connectedAt: 0,
	keyHint: 'k',
	credential: { kind: 'apiKey', key: 'k' } as const
};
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

it('reads the import progress as months and a bar fraction', () => {
	// Nothing imported yet: empty bar, no months done.
	expect(importMonths({ from: '2026-01-01', through: null }, '2026-12-31')).toEqual({
		done: 0,
		total: 11,
		fraction: 0
	});
	// Half the span by days, with the months counted only once their day has passed.
	const half = importMonths({ from: '2026-01-01', through: '2026-07-01' }, '2026-12-31');
	expect(half.done).toBe(6);
	expect(half.total).toBe(11);
	expect(half.fraction).toBeCloseTo(181 / 364, 5);
	// Reached today: full bar, every month.
	expect(importMonths({ from: '2026-01-01', through: '2026-12-31' }, '2026-12-31')).toEqual({
		done: 11,
		total: 11,
		fraction: 1
	});
	// A span of zero days never divides by zero.
	expect(importMonths({ from: '2026-12-31', through: null }, '2026-12-31').fraction).toBe(0);
	expect(importMonths({ from: '2026-12-31', through: '2026-12-31' }, '2026-12-31').fraction).toBe(
		1
	);
	// A through day before the first day clamps the bar at empty rather than negative.
	expect(importMonths({ from: '2026-06-01', through: '2026-01-01' }, '2026-12-31').fraction).toBe(
		0
	);
});
