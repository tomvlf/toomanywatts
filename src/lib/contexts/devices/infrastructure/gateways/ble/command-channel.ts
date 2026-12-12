import { ok, err, type Result } from '$lib/shared-kernel/types';
import type { DeviceClock } from '../../../domain/ports';
import { write, type BleCharacteristic } from './web-bluetooth';

/** Matches a control-point reply to its request: `undefined` means "not a reply to this request". */
export type ReplyMatcher = (request: Uint8Array, reply: Uint8Array) => Result<void> | undefined;
export type CommandChannel = Readonly<{
	send(bytes: Uint8Array): Promise<Result<void>>;
	receive(reply: Uint8Array): void;
	close(): void;
}>;
export const REPLY_TIMEOUT_MS = 3000;

/**
 * Serializes writes so a trainer sees one command at a time. With a matcher, each write waits for
 * its reply or a timeout; without one it completes when the write is acknowledged.
 */
export function commandChannel(
	characteristic: BleCharacteristic,
	clock: DeviceClock,
	matcher?: ReplyMatcher
): CommandChannel {
	let queue: Promise<unknown> = Promise.resolve();
	let closed = false;
	const disconnected = err('The trainer disconnected before confirming the command.');
	let pending: { request: Uint8Array; settle: (result: Result<void>) => void } | null = null;
	const run = (bytes: Uint8Array) =>
		new Promise<Result<void>>((resolve) => {
			let cancel = () => {};
			const settle = (result: Result<void>) => {
				cancel();
				pending = null;
				resolve(result);
			};
			if (matcher) {
				pending = { request: bytes, settle };
				cancel = clock.after(REPLY_TIMEOUT_MS, () =>
					settle(err('The trainer did not answer the command.'))
				);
			}
			write(characteristic, bytes).then(
				() => (matcher ? undefined : settle(ok(undefined))),
				(reason: unknown) =>
					settle(err(reason instanceof Error ? reason.message : 'The command was not sent.'))
			);
		});
	return {
		send(bytes) {
			const next = queue.then(() => (closed ? disconnected : run(bytes)));
			queue = next;
			return next;
		},
		receive(reply) {
			if (!pending || !matcher) return;
			const result = matcher(pending.request, reply);
			if (result) pending.settle(result);
		},
		close() {
			closed = true;
			pending?.settle(disconnected);
		}
	};
}
