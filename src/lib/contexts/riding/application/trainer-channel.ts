// SPDX-License-Identifier: Apache-2.0
/**
 * @file Talks to the trainer: one command at a time, and it remembers what the trainer answered.
 */

import { err, type ClockPort, type Result } from '$lib/shared-kernel/types';

/** A command the trainer accepted, and when it was sent. */
export type Accepted<C> = Readonly<{ command: C; at: number }>;

/**
 * The trainer's side of a ride controller. It sends commands, keeps the last one the trainer
 * accepted and the last refusal, and calls `answered` after every reply. What to send, and
 * when, stays with each controller and its domain rules.
 */
export type TrainerChannel<C> = {
	/** True while a sent command waits for the trainer's answer. */
	busy(): boolean;
	/** The last command the trainer accepted; null before the first. */
	accepted(): Accepted<C> | null;
	/** When the last refusal came back; null after an accepted command or a rider action. */
	failedAt(): number | null;
	/** Why the last command was refused; null once one is accepted. */
	error(): string | null;
	/**
	 * Send now. A command may also go out behind one still in flight: the trainer answers in
	 * order, and the channel stays busy until both are answered.
	 */
	send(command: C): void;
	/** A rider action: the next command no longer waits out the retry interval. */
	forgetRefusal(): void;
};

/** Open a channel to the trainer through `send`; a thrown send counts as a refusal. */
export function trainerChannel<C>(
	clock: ClockPort,
	send: (command: C) => Promise<Result<void>>,
	answered: () => void
): TrainerChannel<C> {
	let accepted: Accepted<C> | null = null;
	let failedAt: number | null = null;
	let error: string | null = null;
	/** Commands sent that the trainer has not answered yet. */
	let inFlight = 0;

	/** Sends one command to the trainer and notes how it went. */
	async function dispatch(command: C) {
		inFlight++;
		const at = clock.now();
		let result: Result<void>;
		try {
			result = await send(command);
		} catch (cause) {
			result = err(String(cause));
		}
		inFlight--;
		if (result.ok) {
			accepted = { command, at };
			failedAt = null;
			error = null;
		} else {
			failedAt = clock.now();
			error = result.error;
		}
		answered();
	}

	return {
		busy: () => inFlight > 0,
		accepted: () => accepted,
		failedAt: () => failedAt,
		error: () => error,
		send: (command) => void dispatch(command),
		/** Lets the next command go out at once, even right after a refusal. */
		forgetRefusal() {
			failedAt = null;
		}
	};
}
