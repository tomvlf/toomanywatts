// SPDX-License-Identifier: Apache-2.0
import { afterEach, expect, it, vi } from 'vitest';
import { err, ok } from '$lib/shared-kernel/types';
import { keptWorker, type WorkerLike } from './kept-worker';

/** A worker double that answers each posted number with its double, from its own task. */
function doubler() {
	const spawned: { posted: unknown[]; terminated: boolean; worker: WorkerLike }[] = [];
	const spawn = () => {
		const record = { posted: [] as unknown[], terminated: false, worker: null! as WorkerLike };
		const worker: WorkerLike = {
			onmessage: null,
			onerror: null,
			onmessageerror: null,
			postMessage(message) {
				record.posted.push(message);
				if (typeof message === 'number')
					queueMicrotask(() =>
						worker.onmessage?.(new MessageEvent('message', { data: ok(message * 2) }))
					);
			},
			terminate() {
				record.terminated = true;
			}
		};
		record.worker = worker;
		spawned.push(record);
		return worker;
	};
	return { spawn, spawned };
}

const options = { idleMs: 1000, failure: 'The test worker failed.', name: 'test worker' };

afterEach(() => vi.useRealTimers());

it('answers consecutive requests in order from one worker', async () => {
	const { spawn, spawned } = doubler();
	const kept = keptWorker<number>({ ...options, spawn });
	expect(kept.ensure()).toEqual(ok(true));
	const replies = await Promise.all([kept.ask(1), kept.ask(2), kept.ask(3)]);
	expect(replies).toEqual([ok(2), ok(4), ok(6)]);
	expect(kept.ensure()).toEqual(ok(false));
	expect(await kept.ask(5)).toEqual(ok(10));
	expect(spawned).toHaveLength(1);
});

it('closes after the idle time and starts afresh on the next ensure', async () => {
	vi.useFakeTimers();
	const { spawn, spawned } = doubler();
	const kept = keptWorker<number>({ ...options, spawn });
	kept.ensure();
	expect(await kept.ask(1)).toEqual(ok(2));
	vi.advanceTimersByTime(999);
	expect(spawned[0].terminated).toBe(false);
	vi.advanceTimersByTime(1);
	expect(spawned[0].terminated).toBe(true);
	// Nothing runs now: posting does not start a worker behind the caller's back.
	expect(kept.send('sync')).toEqual(err('The test worker failed.'));
	expect(await kept.ask(1)).toEqual(err('The test worker failed.'));
	expect(kept.ensure()).toEqual(ok(true));
	expect(spawned).toHaveLength(2);
});

it('holds the idle close while the caller prepares its next request', async () => {
	vi.useFakeTimers();
	const { spawn, spawned } = doubler();
	const kept = keptWorker<number>({ ...options, spawn });
	kept.ensure();
	await kept.ask(1);
	vi.advanceTimersByTime(900);
	// A new job begins: the timer stops until that job's answer arrives.
	kept.ensure();
	vi.advanceTimersByTime(5000);
	expect(spawned[0].terminated).toBe(false);
	expect(kept.send('sync')).toEqual(ok(undefined));
	expect(spawned[0].posted).toEqual([1, 'sync']);
});

it('fails every pending request when the worker crashes, then starts a new one', async () => {
	const { spawn, spawned } = doubler();
	const kept = keptWorker<number>({ ...options, spawn });
	kept.ensure();
	const pending = [kept.ask('no answer'), kept.ask('none either')];
	spawned[0].worker.onerror?.(new Event('error') as ErrorEvent);
	expect(await Promise.all(pending)).toEqual([
		err('The test worker failed.'),
		err('The test worker failed.')
	]);
	expect(spawned[0].terminated).toBe(true);
	expect(kept.ensure()).toEqual(ok(true));
	kept.close();
	expect(spawned[1].terminated).toBe(true);
});

it('reports a worker that cannot start', () => {
	const kept = keptWorker<number>({
		...options,
		spawn: () => {
			throw new Error('No workers here.');
		}
	});
	expect(kept.ensure()).toEqual(err('Cannot start the test worker: Error: No workers here.'));
});

it('settles a request whose postMessage throws without wedging the reply queue', async () => {
	const { spawn, spawned } = doubler();
	const kept = keptWorker<number>({ ...options, spawn });
	kept.ensure();
	const worker = spawned[0].worker;
	const original = worker.postMessage;
	let failNext = true;
	worker.postMessage = (message, transfer) => {
		if (failNext && typeof message === 'number') {
			failNext = false;
			throw new Error('could not clone');
		}
		original.call(worker, message, transfer);
	};
	// The throwing request settles with an error and leaves no stale resolver behind.
	expect(await kept.ask(1)).toEqual(err(expect.stringContaining('could not clone')));
	// Later requests still receive their own replies, in order.
	expect(await kept.ask(2)).toEqual(ok(4));
	expect(await kept.ask(3)).toEqual(ok(6));
	// send reports the clone failure as a Result instead of letting it escape.
	failNext = true;
	expect(kept.send(9)).toEqual(err(expect.stringContaining('could not clone')));
});
