// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import { err, ok } from '$lib/shared-kernel/types';
import { memorySnapshots } from '../../domain/memory';
import { DeleteSnapshot } from './DeleteSnapshot';

it('removes only the selected snapshot and reports a missing ID', async () => {
	const store = memorySnapshots(500);
	await store.create('2026-01-01T00:00:00.000Z', 'manual');
	await store.create('2026-01-02T00:00:00.000Z', 'manual');
	const remove = DeleteSnapshot(store);
	expect(await remove('1')).toEqual(ok(undefined));
	expect(await remove('1')).toEqual(err('Recovery snapshot not found.'));
	expect(await store.list()).toMatchObject({ ok: true, value: [{ id: '2' }] });
});
