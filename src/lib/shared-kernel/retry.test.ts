// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import { err, ok } from './types';
import { retryUntilOk, type Sleep } from './retry';

/** A sleep that records its calls instead of waiting. */
const fakeSleep = (): { sleep: Sleep; calls: number[] } => {
	const calls: number[] = [];
	return {
		calls,
		sleep: (ms) => {
			calls.push(ms);
			return Promise.resolve();
		}
	};
};

it('returns the first ok result without retrying', async () => {
	const { sleep, calls } = fakeSleep();
	let calls2 = 0;
	const result = await retryUntilOk(
		() => {
			calls2++;
			return Promise.resolve(ok('done'));
		},
		4,
		500,
		sleep
	);
	expect(result).toEqual(ok('done'));
	expect(calls2).toBe(1);
	expect(calls).toEqual([]);
});

it('retries after an err result and returns the eventual ok', async () => {
	const { sleep, calls } = fakeSleep();
	let attempt = 0;
	const result = await retryUntilOk(
		() => {
			attempt++;
			return Promise.resolve(attempt < 3 ? err('cold read') : ok('warm'));
		},
		4,
		500,
		sleep
	);
	expect(result).toEqual(ok('warm'));
	expect(attempt).toBe(3);
	expect(calls).toEqual([500, 500]);
});

it('retries after a thrown exception', async () => {
	const { sleep } = fakeSleep();
	let attempt = 0;
	const result = await retryUntilOk(
		() => {
			attempt++;
			if (attempt < 2) throw new Error('transaction aborted');
			return Promise.resolve(ok('recovered'));
		},
		4,
		500,
		sleep
	);
	expect(result).toEqual(ok('recovered'));
	expect(attempt).toBe(2);
});

it('returns the last err when every attempt fails', async () => {
	const { sleep, calls } = fakeSleep();
	const result = await retryUntilOk(
		() => Promise.resolve(err('still cold')),
		3,
		500,
		sleep
	);
	expect(result).toEqual(err('still cold'));
	expect(calls).toEqual([500, 500]);
});

it('synthesizes an error when every attempt throws', async () => {
	const { sleep } = fakeSleep();
	const result = await retryUntilOk(
		() => Promise.reject(new Error('boom')),
		2,
		500,
		sleep
	);
	expect(result.ok).toBe(false);
	if (!result.ok) expect(result.error).toContain('2 attempts');
});

it('does not sleep after the last attempt', async () => {
	const { sleep, calls } = fakeSleep();
	await retryUntilOk(() => Promise.resolve(err('nope')), 3, 500, sleep);
	expect(calls).toHaveLength(2);
});

it('a single attempt never sleeps', async () => {
	const { sleep, calls } = fakeSleep();
	await retryUntilOk(() => Promise.resolve(err('nope')), 1, 500, sleep);
	expect(calls).toEqual([]);
});
