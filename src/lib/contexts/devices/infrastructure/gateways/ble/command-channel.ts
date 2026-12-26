// SPDX-License-Identifier: Apache-2.0
/**
 * @file Sends requests to a trainer one at a time. Trainers get confused by a second request before they
 * answered the first.
 */

import { ok, err, type Result } from '$lib/shared-kernel/types';
import type { DeviceClock } from '../../../domain/ports';
import { write, type BleCharacteristic } from './web-bluetooth';

/** Matches a control-point reply to its request: `undefined` means "not a reply to this request". */
export type ReplyMatcher = (request: Uint8Array, reply: Uint8Array) => Result<void> | undefined;
/** The one-command-at-a-time queue in front of a trainer control point; see `commandChannel`. */
export type CommandChannel = Readonly<{
	/** Queue a complete encoded command and resolve with its transport or protocol outcome. */
	send(bytes: Uint8Array): Promise<Result<void>>;
	/** Offer one notification to the active request's reply matcher. */
	receive(reply: Uint8Array): void;
	/** Fail any pending reply wait and prevent queued commands from starting. */
	close(): void;
}>;
/** FTMS gives a control point procedure 30 s to answer (S2 §4.4.14.3, ATT transaction timeout). */
export const REPLY_TIMEOUT_MS = 30000;
/** After a reply timeout the link is untrusted: FTMS forbids new procedures until it reconnects. */
export const NO_REPLY = 'The trainer did not answer the command.';
/** Every command after a reply timeout fails with this until the trainer reconnects. */
export const STALLED = 'The trainer stopped answering commands. Reconnect it to control it again.';

/**
 * Serializes writes so a trainer sees one command at a time. With a matcher, each write waits for
 * its reply or a timeout; without one it completes when the write is acknowledged. A reply timeout
 * stalls the channel: every later command fails until the link is rebuilt.
 */
export function commandChannel(
	characteristic: BleCharacteristic,
	clock: DeviceClock,
	matcher?: ReplyMatcher,
	onStall: () => void = () => {}
): CommandChannel {
	// The promise chain tracks the queue's tail; pending identifies the request awaiting a reply.
	let queue: Promise<unknown> = Promise.resolve();
	let closed = false;
	let stalled = false;
	const disconnected = err('The trainer disconnected before confirming the command.');
	// Keep the request beside its completion callback so a reply can be matched to the
	// in-flight command rather than accidentally acknowledging the next queued write.
	let pending: { request: Uint8Array; settle: (result: Result<void>) => void } | null = null;
	/** Start one write when it reaches the head; with a matcher only a reply can confirm success. */
	const run = (bytes: Uint8Array) =>
		new Promise<Result<void>>((resolve) => {
			/** No deadline to cancel on write-only channels such as FE-C. */
			let cancel = () => {};
			/** Release the reply slot and timer on completion, transport error, timeout or closure. */
			const settle = (result: Result<void>) => {
				cancel();
				pending = null;
				resolve(result);
			};
			if (matcher) {
				// An indication can arrive before the browser resolves the write promise.
				pending = { request: bytes, settle };
				cancel = clock.after(REPLY_TIMEOUT_MS, () => {
					stalled = true;
					onStall();
					settle(err(NO_REPLY));
				});
			}
			write(characteristic, bytes).then(
				() => (matcher ? undefined : settle(ok(undefined))),
				(reason: unknown) =>
					settle(err(reason instanceof Error ? reason.message : 'The command was not sent.'))
			);
		});
	return {
		/** Chain on completion, not success: a rejected target must not block subsequent commands. */
		send(bytes) {
			const next = queue.then(() => (closed ? disconnected : stalled ? err(STALLED) : run(bytes)));
			queue = next;
			return next;
		},
		/** Ignore unrelated indications without cancelling the current command's deadline. */
		receive(reply) {
			if (!pending || !matcher) return;
			const result = matcher(pending.request, reply);
			if (result) pending.settle(result);
		},
		/** Stop admitting writes and release the current matcher without waiting for its timeout. */
		close() {
			closed = true;
			pending?.settle(disconnected);
		}
	};
}
