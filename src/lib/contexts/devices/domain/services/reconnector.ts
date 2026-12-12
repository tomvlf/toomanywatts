import type { ID } from '$lib/shared-kernel/types';
import type { Connection } from '../model';
import type { DeviceClock, DeviceGateway } from '../ports';

/** Waits between reconnect attempts; the last one repeats (v1 reconnector.js). */
export const RECONNECT_DELAYS_MS = [1000, 2000, 5000, 10000, 30000] as const;

export type ReconnectEvent =
	| { type: 'retrying'; attempt: number; inMs: number; error: string }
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
	gateway: DeviceGateway;
	deviceId: ID;
	clock: DeviceClock;
	onEvent(event: ReconnectEvent): void;
	delays?: readonly number[];
}) {
	let cancel: (() => void) | undefined;
	let attempt = 0;
	let closed = false;
	let busy = false;

	async function retry() {
		cancel = undefined;
		if (closed) return;
		busy = true;
		const result = await gateway.connect(deviceId);
		busy = false;
		if (closed) {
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
		lost() {
			if (closed || busy || cancel) return;
			attempt = 0;
			void retry();
		},
		close() {
			closed = true;
			cancel?.();
			cancel = undefined;
		},
		get closed() {
			return closed;
		}
	};
}
