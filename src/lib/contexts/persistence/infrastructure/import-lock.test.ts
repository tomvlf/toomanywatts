// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import { memoryImportLock, type ImportLock } from '$lib/shared-kernel/import-lock';
import { browserImportLock } from './import-lock';

/** Resolves when the signal aborts, as an import that stops at its next safe moment. */
const untilStopped = (signal: AbortSignal) =>
	new Promise<string>((resolve) =>
		signal.addEventListener('abort', () => resolve('stopped'), { once: true })
	);
const never = () => new Promise<string>(() => {});

describe.each<[string, () => [ImportLock, ImportLock]]>([
	['browser', () => [browserImportLock(), browserImportLock()]],
	[
		'memory',
		() => {
			const lock = memoryImportLock();
			return [lock, lock];
		}
	],
	[
		'browser without Web Locks',
		() => {
			const lock = browserImportLock(null as never);
			return [lock, lock];
		}
	]
])('import lock: %s', (_, tabs) => {
	it('lets background work skip its turn while another tab is busy', async () => {
		const [one, other] = tabs();
		let end = () => {};
		const first = one.attempt(() => new Promise<string>((done) => (end = () => done('first'))));
		await new Promise((done) => setTimeout(done, 5));
		expect(await other.attempt(async () => 'second')).toBeNull();
		end();
		expect(await first).toBe('first');
		expect(await other.attempt(async () => 'second')).toBe('second');
	});
	it('stops the background work of another tab for what the athlete starts', async () => {
		const [one, other] = tabs();
		const order: string[] = [];
		const first = one.attempt(async (signal) => order.push(await untilStopped(signal)));
		await new Promise((done) => setTimeout(done, 5));
		expect(await other.takeOver(async () => order.push('by hand'))).toBe(2);
		await first;
		expect(order).toEqual(['stopped', 'by hand']);
	});
	it('gives the turn back after a failure, and passes the failure on', async () => {
		const [one, other] = tabs();
		const fails = async () => Promise.reject(new Error('full'));
		await expect(one.attempt(fails)).rejects.toThrow('full');
		await expect(other.takeOver(fails)).rejects.toThrow('full');
		expect(await one.attempt(async () => 1)).toBe(1);
	});
});

it('gives up when the other does not stop in time', async () => {
	// Own names, so this never-ending holder cannot block the other tests.
	const held = new Set<string>();
	const locks = {
		request: (name: string, options: LockOptions, run: (lock: unknown) => unknown) => {
			if (!held.has(name)) return (held.add(name), Promise.resolve(run({})));
			return new Promise((_, reject) =>
				options.signal?.addEventListener('abort', () => reject(new DOMException('', 'AbortError')))
			);
		}
	} as never;
	const lock = browserImportLock(locks, undefined, 20);
	void lock.attempt(never);
	expect(await lock.takeOver(async () => 1)).toBeNull();
	const memory = memoryImportLock(false);
	void memory.attempt(never);
	expect(await memory.takeOver(async () => 1)).toBeNull();
});
