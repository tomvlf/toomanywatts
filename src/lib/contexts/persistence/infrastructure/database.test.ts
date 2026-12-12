// SPDX-License-Identifier: Apache-2.0
import { it, expect } from 'vitest';
import { recordStore } from './database';
import { memoryRecords } from '../domain/memory';
it.each([
	['indexeddb', () => recordStore<{ id: string; name: string }>('devices.saved')],
	['memory', () => memoryRecords<{ id: string; name: string }>()]
])('upserts and removes %s records in one batch', async (_name, open) => {
	const store = open();
	await store.putAll([
		{ id: 'a', name: 'KICKR' },
		{ id: 'b', name: 'Strap' }
	]);
	await store.putAll([{ id: 'a', name: 'KICKR CORE' }]);
	await store.remove('b');
	expect(await store.list()).toEqual([{ id: 'a', name: 'KICKR CORE' }]);
	expect(await store.get('a')).toEqual({ id: 'a', name: 'KICKR CORE' });
});
