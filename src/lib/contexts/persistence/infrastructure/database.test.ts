// SPDX-License-Identifier: Apache-2.0
import { it, expect } from 'vitest';
import { recordStore } from './database';
import { memoryRecords } from '../domain/memory';
import type { RecordStorePort } from '../domain/ports';
type Row = { id: string; name: string };
const stores: [string, () => RecordStorePort<Row>][] = [
	['indexeddb', () => recordStore<Row>('devices.saved')],
	['memory', () => memoryRecords<Row>()]
];
it.each(stores)('upserts and removes %s records in one batch', async (_name, open) => {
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

it.each(stores)('reads %s records page by page in ID order', async (_name, open) => {
	const store = open();
	await store.putAll(['c', 'a', 'e', 'b', 'd'].map((id) => ({ id, name: id })));
	const page = async (after: string | null) =>
		(await store.listAfter(after, 2)).map((row) => row.id);
	expect(await page(null)).toEqual(['a', 'b']);
	expect(await page('b')).toEqual(['c', 'd']);
	expect(await page('d')).toEqual(['e']);
	expect(await page('e')).toEqual([]);
});
