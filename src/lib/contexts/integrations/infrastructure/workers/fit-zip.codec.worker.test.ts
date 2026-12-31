// SPDX-License-Identifier: Apache-2.0
import { expect, it, vi } from 'vitest';
import { zipEntries } from '$lib/formats/zip';

/** Fresh module state per test: the worker binds its handler on import. */
async function run(data: unknown) {
	const scope = { postMessage: vi.fn(), onmessage: (_: MessageEvent) => {} };
	vi.stubGlobal('self', scope);
	try {
		vi.resetModules();
		await import('./fit-zip.codec.worker');
		scope.onmessage(new MessageEvent('message', { data }));
		return scope.postMessage.mock.calls[0];
	} finally {
		vi.unstubAllGlobals();
	}
}

it('unpacks every entry and transfers the buffers back', async () => {
	const archive = zipEntries(
		new Map([
			['i1_Ride.fit', new Uint8Array([1, 2, 3])],
			['i2_Run.fit', new Uint8Array([4, 5])]
		])
	);
	const [result, options] = await run(archive);
	expect(result.ok).toBe(true);
	const entries = result.value as { name: string; bytes: Uint8Array }[];
	expect(entries.map((entry) => entry.name)).toEqual(['i1_Ride.fit', 'i2_Run.fit']);
	expect([...entries[0].bytes]).toEqual([1, 2, 3]);
	expect([...entries[1].bytes]).toEqual([4, 5]);
	expect(options.transfer).toEqual(entries.map((entry) => entry.bytes.buffer));
});

it('reports a broken archive honestly, never as a partial answer', async () => {
	const [result] = await run(new Uint8Array([1, 2, 3]));
	expect(result.ok).toBe(false);
});
