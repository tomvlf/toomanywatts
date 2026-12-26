// SPDX-License-Identifier: Apache-2.0
/**
 * @file Tries to get a lost device back, first quickly and then with longer pauses, to spare the battery.
 */

import type { ID } from '$lib/shared-kernel/types';
import type { Connection } from '../model';
import type { DeviceClock, DeviceGateway } from '../ports';

/** Waits between reconnect attempts; the last one repeats (v1 reconnector.js). */
export const RECONNECT_DELAYS_MS = [1000, 2000, 5000, 10000, 30000] as const;

/**
 * What the reconnector reports: another attempt is scheduled (with its delay and the last
 * error), or the link is back.
 */
export type ReconnectEvent =
	/** Not yet back: which attempt, how long until the next one and what went wrong. */
	| { type: 'retrying'; attempt: number; inMs: number; error: string }
	/** The device is back. */
	| { type: 'back'; connection: Connection };

/**
 * Keeps a dropped link alive: the first attempt runs at once, later ones wait for an
 * escalating delay until it works or close() is called. Pure policy: the gateway and
 * the clock are injected, so tests drive it with the simulator and a manual clock.
 */
export function reconnector({
	gateway,
	deviceId,
	clock,
	onEvent,
	delays = RECONNECT_DELAYS_MS
}: {
	/** The code that speaks to the device. */
	gateway: DeviceGateway;
	/** The device to get back. */
	deviceId: ID;
	/** The time, and a way to wait. */
	clock: DeviceClock;
	/** Notify the session owner after each failed attempt or the first successful recovery. */
	onEvent(event: ReconnectEvent): void;
	/** Nonempty backoff schedule in milliseconds; the first attempt does not use a delay. */
	delays?: readonly number[];
}) {
	// A scheduled wait and an in-flight connect both suppress duplicate loss notifications.
	let cancel: (() => void) | undefined;
	let attempt = 0;
	let closed = false;
	let busy = false;

	/** Try the same authorized device; report recovery or schedule the next attempt on failure. */
	async function retry() {
		cancel = undefined;
		if (closed) return;
		busy = true;
		const result = await gateway.connect(deviceId);
		busy = false;
		if (closed) {
			// Closing cancels timers, not an in-flight GATT connect. Release a late success.
			if (result.ok) await gateway.disconnect();
			return;
		}
		if (result.ok) {
			attempt = 0;
			onEvent({ type: 'back', connection: result.value });
			return;
		}
		attempt++;
		const inMs = delays[Math.min(attempt - 1, delays.length - 1)];
		onEvent({ type: 'retrying', attempt, inMs, error: result.error });
		cancel = clock.after(inMs, () => void retry());
	}
	return {
		/** Start a single immediate recovery loop for an unexpected drop. */
		lost() {
			if (closed || busy || cancel) return;
			attempt = 0;
			void retry();
		},
		/** Permanently retire this loop when the board releases its protocol. */
		close() {
			closed = true;
			cancel?.();
			cancel = undefined;
		},
		/** Distinguish permanent teardown from an idle loop ready for the next drop. */
		get closed() {
			return closed;
		}
	};
}
