// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import { err, ok, type Result } from '$lib/shared-kernel/types';
import { trainerChannel } from './trainer-channel';

/** A trainer whose answers the test releases one at a time, in the order they were sent. */
function harness() {
	let time = 0;
	let answers = 0;
	const pending: ((result: Result<void>) => void)[] = [];
	const channel = trainerChannel<number>(
		{ now: () => time },
		() => new Promise((resolve) => pending.push(resolve)),
		() => answers++
	);
	return {
		channel,
		at: (ms: number) => (time = ms),
		answers: () => answers,
		async answer(result: Result<void>) {
			pending.shift()?.(result);
			await Promise.resolve();
			await Promise.resolve();
		}
	};
}

it('keeps an accepted command with the time it was sent', async () => {
	const { channel, at, answer, answers } = harness();
	at(1_000);
	channel.send(200);
	expect(channel.busy()).toBe(true);
	expect(channel.accepted()).toBeNull();
	at(1_400);
	await answer(ok(undefined));
	expect(channel.busy()).toBe(false);
	expect(channel.accepted()).toEqual({ command: 200, at: 1_000 });
	expect(channel.failedAt()).toBeNull();
	expect(channel.error()).toBeNull();
	expect(answers()).toBe(1);
});

it('reports a refusal with its time and reason, and keeps the last accepted command', async () => {
	const { channel, at, answer } = harness();
	channel.send(200);
	await answer(ok(undefined));
	at(5_000);
	channel.send(250);
	at(5_300);
	await answer(err('Trainer busy'));
	expect(channel.accepted()).toEqual({ command: 200, at: 0 });
	expect(channel.failedAt()).toBe(5_300);
	expect(channel.error()).toBe('Trainer busy');
});

it('counts a send that throws as a refusal', async () => {
	let answers = 0;
	const channel = trainerChannel<number>(
		{ now: () => 7 },
		async () => {
			throw new Error('GATT disconnected');
		},
		() => answers++
	);
	channel.send(100);
	await Promise.resolve();
	await Promise.resolve();
	expect(channel.busy()).toBe(false);
	expect(channel.error()).toBe('Error: GATT disconnected');
	expect(channel.failedAt()).toBe(7);
	expect(answers).toBe(1);
});

it('stays busy until every command in flight is answered, and keeps the last in order', async () => {
	const { channel, answer, answers } = harness();
	channel.send(300);
	channel.send(20);
	await answer(ok(undefined));
	expect(channel.busy()).toBe(true);
	expect(channel.accepted()?.command).toBe(300);
	await answer(ok(undefined));
	expect(channel.busy()).toBe(false);
	expect(channel.accepted()?.command).toBe(20);
	expect(answers()).toBe(2);
});

it('forgets a refusal for a rider action, but keeps its reason until a command is accepted', async () => {
	const { channel, answer } = harness();
	channel.send(200);
	await answer(err('Trainer busy'));
	channel.forgetRefusal();
	expect(channel.failedAt()).toBeNull();
	expect(channel.error()).toBe('Trainer busy');
	channel.send(210);
	await answer(ok(undefined));
	expect(channel.error()).toBeNull();
});
