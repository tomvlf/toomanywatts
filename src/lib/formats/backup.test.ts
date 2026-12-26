// SPDX-License-Identifier: Apache-2.0
import { createHash } from 'node:crypto';
import { gunzipSync, gzipSync } from 'node:zlib';
import { expect, it } from 'vitest';
import { BackupDocument, gzipBackup, readBackup } from './backup';

const LIMIT = 1024 * 1024;
const exportedAt = '2026-01-01T00:00:00.000Z';
const file = (text: string | Uint8Array) => new Blob([new Uint8Array(gzipSync(text))]);

/** Put the rows back where the document holds their numbers. */
function withRows(value: unknown, rows: readonly unknown[], depth = 0): unknown {
	if (value === null || typeof value !== 'object') return value;
	if (depth === 3) return rows[(value as { row: number }).row];
	const container = value as Record<string, unknown>;
	for (const key of Object.keys(container))
		container[key] = withRows(container[key], rows, depth + 1);
	return container;
}
async function read(text: string | Uint8Array, limit = LIMIT) {
	const parts = readBackup(file(text), limit);
	const rows: unknown[] = [];
	for (;;) {
		const { done, value } = await parts.next();
		if (done) return withRows(value, rows);
		if (value.kind === 'row') rows.push(value.row);
	}
}

const stores = {
	'a.rows': [
		{ id: '1', text: 'braces } ] in "quotes" and a \\ slash \\"', deep: [[{ x: [1, 2] }]] },
		{ id: '2', text: 'é 漢 🚴', none: null }
	],
	'b.empty': [],
	'c.rows': [{ id: '{"row":0}', row: 0 }]
};
const json = (rows: readonly unknown[]) => rows.map((row) => JSON.stringify(row));

it('writes exactly the text JSON.stringify writes, with its checksum last', () => {
	const backup = gzipBackup(exportedAt, LIMIT);
	backup.add('a.rows', json(stores['a.rows'].slice(0, 1)));
	backup.add('a.rows', json(stores['a.rows'].slice(1)));
	backup.add('b.empty', []);
	backup.add('c.rows', json(stores['c.rows']));
	const payload = { version: 3, exportedAt, device: 'browser', stores };
	const checksum = createHash('sha256').update(JSON.stringify(payload)).digest('hex');
	expect(gunzipSync(backup.end()).toString()).toBe(JSON.stringify({ ...payload, checksum }));
	const document = new BackupDocument(payload);
	for (const [store, rows] of Object.entries(stores)) document.add(store, json(rows));
	expect(document.end()).toBe(checksum);
});

it('names each list before its rows, with the fields read so far', async () => {
	const parts = [];
	for await (const part of readBackup(file(JSON.stringify({ version: 3, stores })), LIMIT))
		parts.push(part.kind === 'list' ? part.name : 'row');
	expect(parts).toEqual(['a.rows', 'row', 'row', 'b.empty', 'c.rows', 'row']);
	const first = await readBackup(file(JSON.stringify({ version: 3, stores })), LIMIT).next();
	expect(first.value).toEqual({
		kind: 'list',
		name: 'a.rows',
		before: '{"version":3,"stores":{"a.rows":['
	});
});

it('refuses to write or read a document over the size limit', async () => {
	const backup = gzipBackup(exportedAt, 1000);
	expect(() => {
		backup.add('a.rows', [JSON.stringify('x'.repeat(2000))]);
		backup.end();
	}).toThrow(/size limit/);
	await expect(read(JSON.stringify('x'.repeat(2000)), 1000)).rejects.toThrow(/size limit/);
});

it('reads what JSON.parse reads, whatever the layout, order and depth', async () => {
	const documents: unknown[] = [
		{ version: 3, exportedAt, device: 'browser', stores, checksum: 'x' },
		{ checksum: 'x', stores, version: 4 },
		{ stores: { a: [1, 'two', null, [3], [], {}], b: { c: { d: [{}] } }, e: 5 } },
		[[[[{ a: 1 }]]]],
		{},
		'text',
		7
	];
	for (const document of documents)
		for (const indent of [undefined, 2]) {
			const text = JSON.stringify(document, null, indent);
			expect(await read(text)).toEqual(JSON.parse(text));
		}
	// A repeated name keeps its last value, as JSON.parse does.
	const twice = '{"stores":{"a":[{"x":1}],"a":[{"x":2}]}}';
	expect(await read(twice)).toEqual(JSON.parse(twice));
});

it('reads text whose characters and rows are cut anywhere between chunks', async () => {
	// Incompressible filler makes the decompressor split its output at arbitrary bytes.
	const rows = Array.from({ length: 3000 }, (_, index) => ({
		id: `é🚴${index}`,
		text: createHash('sha256').update(String(index)).digest('base64') + '漢'.repeat(index % 7)
	}));
	const document = { stores: { a: rows } };
	expect(await read(JSON.stringify(document))).toEqual(document);
});

it.each([
	'',
	'{',
	'{"stores":{"a":[{"x":1}}',
	'{"stores":{"a":[{"x":1]]}}',
	'{"stores":{"a":[{"x":1} {"x":2}]}}',
	'{"stores":{"a":[{"x":1},]}}',
	'{"stores":{"a":[{"x"}]}}',
	'{"stores":{"a":[{"x":1}]}}]',
	'{"stores":{"a":[{"x":"unterminated}]}}'
])('refuses %j as invalid JSON', async (text) => {
	await expect(read(text)).rejects.toThrow(/invalid JSON/);
});

it('refuses bytes that are not UTF-8, inside a row and outside', async () => {
	const bytes = (text: string) => Uint8Array.from(text, (char) => char.charCodeAt(0));
	await expect(read(bytes('{"stores":{"a":[{"x":"\xff"}]}}'))).rejects.toThrow(TypeError);
	await expect(read(bytes('{"device":"\xff"}'))).rejects.toThrow(TypeError);
});
