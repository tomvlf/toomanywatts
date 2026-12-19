// SPDX-License-Identifier: Apache-2.0
import { expect, it, vi } from 'vitest';
import { ok } from '$lib/shared-kernel/types';
import { workerFitEncoder } from './fit-encoder';

const activity = { sport: 'ride', startedAt: 0, samples: [], laps: [] };

function fakeWorker() {
	const worker = {
		onmessage: null as ((event: MessageEvent) => void) | null,
		onerror: null as ((event: Pick<ErrorEvent, 'message'>) => void) | null,
		postMessage: vi.fn(),
		terminate: vi.fn()
	};
	return worker;
}

it('returns the worker reply and closes it', async () => {
	const worker = fakeWorker();
	const pending = workerFitEncoder(() => worker).encode(activity);
	expect(worker.postMessage).toHaveBeenCalledWith(activity);
	worker.onmessage!(new MessageEvent('message', { data: ok(new Uint8Array([1])) }));
	expect(await pending).toEqual(ok(new Uint8Array([1])));
	expect(worker.terminate).toHaveBeenCalled();
});

it.each([
	['', 'unknown error'],
	['worker crashed', 'worker crashed']
])('reports a crashed worker with message %j', async (message, expected) => {
	const worker = fakeWorker();
	const pending = workerFitEncoder(() => worker).encode(activity);
	worker.onerror!({ message });
	expect(await pending).toEqual({ ok: false, error: `The FIT encoder failed: ${expected}` });
	expect(worker.terminate).toHaveBeenCalled();
});

it('reports an unstartable worker', async () => {
	const failed = await workerFitEncoder(() => {
		throw new Error('no workers');
	}).encode(activity);
	expect(failed).toEqual({
		ok: false,
		error: 'The FIT encoder could not start: Error: no workers'
	});
});

it('starts the codec worker as a module worker', async () => {
	const created: unknown[][] = [];
	class FakeWorker {
		onmessage: ((event: MessageEvent) => void) | null = null;
		onerror = null;
		constructor(...args: unknown[]) {
			created.push(args);
		}
		postMessage() {
			this.onmessage!(new MessageEvent('message', { data: ok(new Uint8Array()) }));
		}
		terminate() {}
	}
	vi.stubGlobal('Worker', FakeWorker);
	try {
		expect((await workerFitEncoder().encode(activity)).ok).toBe(true);
		expect(String(created[0][0])).toMatch(/fit\.codec\.worker/);
		expect(created[0][1]).toEqual({ type: 'module' });
	} finally {
		vi.unstubAllGlobals();
	}
});
