// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it, vi } from 'vitest';
import { ok } from '$lib/shared-kernel/types';
import { matchFitFileNames, workerFitUnzip } from './fit-zip';

describe('matchFitFileNames', () => {
	it('matches the id before the first underscore, with or without an i prefix', () => {
		const matched = matchFitFileNames(
			['i123_Night_Ride.fit', '456_Morning_Ride.fit', '789.fit'],
			['i123', '456', '789']
		);
		expect([...matched.entries()]).toEqual([
			['i123_Night_Ride.fit', 'i123'],
			['456_Morning_Ride.fit', '456'],
			['789.fit', '789']
		]);
	});

	it('matches the reverse prefix direction, directories and an uppercase extension', () => {
		const matched = matchFitFileNames(
			['files/123_Ride.fit', '456_Ride.FIT'],
			['i123', 'i456']
		);
		expect([...matched.entries()]).toEqual([
			['files/123_Ride.fit', 'i123'],
			['456_Ride.FIT', 'i456']
		]);
	});

	it('leaves out entries that match no requested id, and never matches an id twice', () => {
		const matched = matchFitFileNames(
			['i1_Ride.fit', 'i1_Ride_again.fit', 'i9_Unknown.fit', 'notes.txt'],
			['i1']
		);
		expect([...matched.entries()]).toEqual([['i1_Ride.fit', 'i1']]);
	});

	it('does not match a partial id', () => {
		expect([...matchFitFileNames(['123_Ride.fit'], ['12']).entries()]).toEqual([]);
		expect([...matchFitFileNames([], ['i1']).entries()]).toEqual([]);
		expect([...matchFitFileNames(['i1_Ride.fit'], []).entries()]).toEqual([]);
	});

	it('matches an id that itself contains an underscore', () => {
		const matched = matchFitFileNames(['a_b_Ride.fit', 'c_d.fit'], ['a_b', 'c_d']);
		expect([...matched.entries()]).toEqual([
			['a_b_Ride.fit', 'a_b'],
			['c_d.fit', 'c_d']
		]);
	});
});

function fakeWorker() {
	const worker = {
		onmessage: null as ((event: MessageEvent) => void) | null,
		onerror: null as ((event: Pick<ErrorEvent, 'message'>) => void) | null,
		postMessage: vi.fn(),
		terminate: vi.fn()
	};
	return worker;
}

describe('workerFitUnzip', () => {
	it('sends the archive bytes and returns the worker reply, then closes it', async () => {
		const worker = fakeWorker();
		const bytes = new Uint8Array([1, 2, 3]);
		const pending = workerFitUnzip(() => worker)(bytes);
		expect(worker.postMessage).toHaveBeenCalledWith(bytes);
		const reply = ok([{ name: 'i1_Ride.fit', bytes: new Uint8Array([4]) }]);
		worker.onmessage!(new MessageEvent('message', { data: reply }));
		expect(await pending).toEqual(reply);
		expect(worker.terminate).toHaveBeenCalled();
	});

	it.each([
		['', 'unknown error'],
		['worker crashed', 'worker crashed']
	])('reports a crashed worker with message %j', async (message, expected) => {
		const worker = fakeWorker();
		const pending = workerFitUnzip(() => worker)(new Uint8Array([1]));
		worker.onerror!({ message });
		expect(await pending).toEqual({ ok: false, error: `The FIT archive worker failed: ${expected}` });
		expect(worker.terminate).toHaveBeenCalled();
	});

	it('reports an unstartable worker', async () => {
		const failed = await workerFitUnzip(() => {
			throw new Error('no workers');
		})(new Uint8Array([1]));
		expect(failed).toEqual({
			ok: false,
			error: 'The FIT archive worker could not start: Error: no workers'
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
				this.onmessage!(new MessageEvent('message', { data: ok([]) }));
			}
			terminate() {}
		}
		vi.stubGlobal('Worker', FakeWorker);
		try {
			expect((await workerFitUnzip()(new Uint8Array([1]))).ok).toBe(true);
			expect(String(created[0][0])).toMatch(/fit-zip\.codec\.worker/);
			expect(created[0][1]).toEqual({ type: 'module' });
		} finally {
			vi.unstubAllGlobals();
		}
	});
});
