// SPDX-License-Identifier: Apache-2.0
/**
 * @file Keeps track of which devices are connected and what they last reported.
 */

import type { Timestamp } from '$lib/shared-kernel/value-objects';
import type {
	ConnectionState,
	ControlTarget,
	DeviceCapabilities,
	DeviceInfo,
	Protocol,
	SensorSample
} from '../model';
import type { ClockPort } from '../ports';

/** Latest protocol snapshot; device identity can outlive the link, but the sample is cleared on loss. */
export type ConnectionStatus = Readonly<{
	/** The language of the link; there is at most one device for each. */
	protocol: Protocol;
	/** Connecting, connected, trying again or disconnected. */
	state: ConnectionState;
	/** The device; null when none was connected yet. */
	device: DeviceInfo | null;
	/** What it can do; null until it is connected. */
	capabilities: DeviceCapabilities | null;
	/** What it was last asked to do, to repeat after a lost link. */
	control: ControlTarget | null;
	/** The newest reading; null when there is none. */
	sample: SensorSample | null;
	/** How many times it tried to connect again. */
	attempt: number;
	/** Why it failed, in words for the rider. */
	error: string | null;
	/** Trouble on a live link, such as a refused Start or lost control; null when there is none. */
	notice: string | null;
	/** Time this state began, not the time of the most recent sample or retry. */
	since: Timestamp;
}>;

/** In-memory aggregate of live connections, one per protocol, plus their teardown. */
export function connectionBoard(clock: ClockPort) {
	const rows = new Map<Protocol, ConnectionStatus>();
	const teardowns = new Map<Protocol, () => void>();
	const listeners = new Set<(rows: ConnectionStatus[]) => void>();
	/** Copy rows in protocol insertion order, also the default trainer selection order. */
	const list = () => [...rows.values()];
	return {
		list,
		/** Distinguish a never-seen protocol from one with a disconnected status row. */
		get: (protocol: Protocol) => rows.get(protocol),
		/** Merge one session update and notify synchronously; omitted fields retain their last value. */
		set(protocol: Protocol, patch: Partial<Omit<ConnectionStatus, 'protocol' | 'since'>>) {
			const previous = rows.get(protocol);
			const state = patch.state ?? previous?.state ?? 'disconnected';
			rows.set(protocol, {
				protocol,
				state,
				device: null,
				capabilities: null,
				control: null,
				sample: null,
				attempt: 0,
				error: null,
				notice: null,
				...previous,
				...patch,
				since: (previous && previous.state === state ? previous.since : clock.now()) as Timestamp
			});
			for (const listener of listeners) listener(list());
		},
		/** Retire any previous session's listeners and retry loop before taking ownership of this one. */
		track(protocol: Protocol, teardown: () => void) {
			teardowns.get(protocol)?.();
			teardowns.set(protocol, teardown);
		},
		/** Stop session callbacks without closing the gateway or removing the status row. */
		release(protocol: Protocol) {
			teardowns.get(protocol)?.();
			teardowns.delete(protocol);
		},
		/** Seed a view immediately, then push full snapshots until the returned disposer runs. */
		subscribe(listener: (rows: ConnectionStatus[]) => void) {
			listeners.add(listener);
			listener(list());
			return () => void listeners.delete(listener);
		}
	};
}
/** The aggregate that holds one live connection per protocol; see `connectionBoard`. */
export type ConnectionBoard = ReturnType<typeof connectionBoard>;
