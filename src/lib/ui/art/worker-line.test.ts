// SPDX-License-Identifier: Apache-2.0
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { workerLine } from './worker-line';

type Ask = Readonly<{ id: number; what: string }>;
type Reply = Readonly<{ id: number; said?: string; error?: string }>;

/** A worker that answers when the test says so. */
class FakeWorker {
	asked: Ask[] = [];
	stopped = false;
	onmessage?: (event: { data: Reply }) => void;
	onerror?: (event: { message: string }) => void;
	postMessage = (ask: Ask) => void this.asked.push(ask);
	terminate = () => void (this.stopped = true);
}
let made: FakeWorker[];
beforeEach(() => {
	vi.useFakeTimers();
	made = [];
});
afterEach(() => vi.useRealTimers());
const open = () =>
	workerLine<Ask, Reply>(() => {
		made.push(new FakeWorker());
		return made.at(-1) as unknown as Worker;
	});

it('gives every question its own answer, whatever the order', async () => {
	const ask = open();
	expect(made).toHaveLength(0);
	const [first, second] = [ask({ what: 'sea' }), ask({ what: 'hill' })];
	const [one, two] = made[0]!.asked;
	made[0]!.onmessage!({ data: { id: two!.id, said: 'a hill' } });
	made[0]!.onmessage!({ data: { id: one!.id, said: 'a sea' } });
	await expect(first).resolves.toMatchObject({ said: 'a sea' });
	await expect(second).resolves.toMatchObject({ said: 'a hill' });
	expect(made).toHaveLength(1);
});

it('passes a failure on, and keeps working', async () => {
	const ask = open();
	const lost = ask({ what: 'sea' });
	made[0]!.onmessage!({ data: { id: made[0]!.asked[0]!.id, error: 'no room' } });
	await expect(lost).rejects.toThrow('no room');
	void ask({ what: 'hill' });
	expect(made).toHaveLength(1);
});

it('tells everyone who waits when the worker breaks, and starts a new one', async () => {
	const ask = open();
	const lost = [ask({ what: 'sea' }), ask({ what: 'hill' })];
	made[0]!.onerror!({ message: 'boom' });
	for (const one of lost) await expect(one).rejects.toThrow('boom');
	void ask({ what: 'sea' });
	expect(made).toHaveLength(2);
});

it('stops after a while without questions, and not before', async () => {
	const ask = open();
	const done = ask({ what: 'sea' });
	made[0]!.onmessage!({ data: { id: made[0]!.asked[0]!.id } });
	await done;
	vi.advanceTimersByTime(15_000);
	const next = ask({ what: 'hill' });
	vi.advanceTimersByTime(60_000);
	expect(made[0]!.stopped).toBe(false);
	made[0]!.onmessage!({ data: { id: made[0]!.asked[1]!.id } });
	await next;
	vi.advanceTimersByTime(20_000);
	expect(made[0]!.stopped).toBe(true);
});
