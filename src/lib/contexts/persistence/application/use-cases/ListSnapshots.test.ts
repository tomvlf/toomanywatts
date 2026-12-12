// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import { err, ok } from '$lib/shared-kernel/types';
import { memorySnapshots } from '../../domain/memory';
import { ListSnapshots } from './ListSnapshots';

it('lists recovery copies as metadata and distinguishes failures from an empty list', async () => {
	const store = memorySnapshots(500);
	expect(await ListSnapshots(store)()).toEqual(ok([]));
	await store.create('2026-01-01T00:00:00.000Z', 'manual');
	expect(await ListSnapshots(store)()).toMatchObject({
		ok: true,
		value: [{ id: '1', sizeBytes: 500, reason: 'manual' }]
	});
	const offline = err('Snapshot storage is unavailable.');
	expect(await ListSnapshots({ ...store, list: async () => offline })()).toEqual(offline);
});
