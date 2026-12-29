// SPDX-License-Identifier: Apache-2.0
/**
 * @file Recovers a dropped device link without rider intervention. The first retry fires
 * immediately; subsequent retries wait on a doubling schedule that levels off at half a
 * minute, balancing recovery speed against battery drain on low-power phones.
 */

import type { ID } from '$lib/shared-kernel/types';
import type { Connection } from '../model';
import type { DeviceClock, DeviceGateway } from '../ports';

/**
 * Backoff schedule in milliseconds between retry attempts. The schedule doubles from a
 * 1.5 s base and caps at 30 s; the final entry repeats indefinitely until the link
 * recovers or the session is closed. Values are chosen for GSM-type hardware where
 * aggressive polling drains the battery without improving recovery odds.
 */
export const RETRY_BACKOFF_MS: readonly number[] = [1500, 3000, 6000, 12000, 24000, 30000];

/** What the recovery loop reports to its owner after each attempt. */
export type ReconnectEvent =
	| {
			/** Another attempt is scheduled: which one, the wait, and the last failure. */
			type: 'retrying';
			attempt: number;
			inMs: number;
			error: string;
	  }
	| { type: 'back'; connection: Connection };

/** Dependencies and callback for a single device's recovery loop. */
export type ReconnectorOptions = {
	/** The transport that re-establishes the link. */
	gateway: DeviceGateway;
	/** Which saved device to redial. */
	deviceId: ID;
	/** Time source and scheduler; injected so tests drive time manually. */
	clock: DeviceClock;
	/** Receives every state change. */
	onEvent: (event: ReconnectEvent) => void;
	/** Override the backoff schedule (must be non-empty). */
	backoffMs?: readonly number[];
};

/**
 * Owns one device's automatic recovery. A single instance tracks one link for its
 * whole lifetime: `lost()` starts (or restarts) the retry cycle, `close()` retires it
 * permanently. Duplicate `lost()` calls while a retry is pending or a connect is
 * in-flight are ignored, so a flapping link cannot spawn parallel loops.
 */
export class Reconnector {
	private readonly gateway: DeviceGateway;
	private readonly deviceId: ID;
	private readonly clock: DeviceClock;
	private readonly onEvent: (event: ReconnectEvent) => void;
	private readonly backoff: readonly number[];

	private attempt = 0;
	private retired = false;
	private connecting = false;
	private cancelTimer: (() => void) | undefined;

	constructor({ gateway, deviceId, clock, onEvent, backoffMs }: ReconnectorOptions) {
		this.gateway = gateway;
		this.deviceId = deviceId;
		this.clock = clock;
		this.onEvent = onEvent;
		const schedule = backoffMs ?? RETRY_BACKOFF_MS;
		if (schedule.length === 0) throw new Error('Backoff schedule must not be empty.');
		this.backoff = schedule;
	}

	/** Whether `close()` has been called; a closed reconnector never fires again. */
	get closed(): boolean {
		return this.retired;
	}

	/**
	 * Notify the loop that the link dropped. The first call starts the cycle with an
	 * immediate redial; calls while a timer is pending or a connect is in-flight are
	 * no-ops, and calls after `close()` are ignored.
	 */
	lost(): void {
		if (this.retired || this.connecting || this.cancelTimer) return;
		this.attempt = 0;
		void this.redial();
	}

	/** Permanently stop the loop. Cancels any pending timer; an in-flight connect is released. */
	close(): void {
		this.retired = true;
		this.cancelTimer?.();
		this.cancelTimer = undefined;
	}

	/** One redial attempt; schedules the next on failure, reports recovery on success. */
	private async redial(): Promise<void> {
		this.cancelTimer = undefined;
		if (this.retired) return;
		this.connecting = true;
		const result = await this.gateway.connect(this.deviceId);
		this.connecting = false;
		if (this.retired) {
			// The owner closed mid-connect; drop a late success instead of leaking a link.
			if (result.ok) await this.gateway.disconnect();
			return;
		}
		if (result.ok) {
			this.attempt = 0;
			this.onEvent({ type: 'back', connection: result.value });
			return;
		}
		this.attempt += 1;
		const waitMs = this.backoff[Math.min(this.attempt - 1, this.backoff.length - 1)];
		this.onEvent({ type: 'retrying', attempt: this.attempt, inMs: waitMs, error: result.error });
		this.cancelTimer = this.clock.after(waitMs, () => void this.redial());
	}
}

/**
 * Convenience factory matching the previous closure-style API. Prefer `new Reconnector(...)`
 * in new code; this exists so existing call sites keep working unchanged.
 */
export function reconnector(options: ReconnectorOptions): {
	lost: () => void;
	close: () => void;
	readonly closed: boolean;
} {
	const instance = new Reconnector(options);
	return {
		lost: () => instance.lost(),
		close: () => instance.close(),
		get closed() {
			return instance.closed;
		}
	};
}
