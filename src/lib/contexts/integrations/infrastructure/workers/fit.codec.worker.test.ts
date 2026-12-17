// SPDX-License-Identifier: Apache-2.0
import { expect, it, vi } from 'vitest';
import { parseFit } from '$lib/formats/fit';

/** Fresh module state per test: the worker binds its handler on import. */
async function run(data: unknown) {
	const scope = { postMessage: vi.fn(), onmessage: (_: MessageEvent) => {} };
	vi.stubGlobal('self', scope);
	try {
		vi.resetModules();
		await import('./fit.codec.worker');
		scope.onmessage(new MessageEvent('message', { data }));
		return scope.postMessage.mock.calls[0];
	} finally {
		vi.unstubAllGlobals();
	}
}

const sample = (at: number) => ({
	at,
	power: 200,
	hr: null,
	cadence: 90,
	speed: 8,
	lat: 51,
	lng: 4,
	alt: null
});

it('encodes a FIT file the parser reads back, transferring its buffer', async () => {
	const startedAt = Date.parse('2026-12-01T10:00:00Z');
	const [result, options] = await run({
		sport: 'ride',
		startedAt,
		samples: [sample(startedAt), sample(startedAt + 1000)],
		laps: []
	});
	expect(result.ok).toBe(true);
	expect(options.transfer).toEqual([result.value.buffer]);
	const parsed = parseFit(result.value);
	expect(parsed.ok && parsed.value.samples.map((row) => [row.power, row.hr])).toEqual([
		[200, null],
		[200, null]
	]);
});

it('reports what it cannot encode', async () => {
	const [result] = await run({ sport: 'ride', startedAt: 0, samples: [], laps: [] });
	expect(result.ok).toBe(false);
});
