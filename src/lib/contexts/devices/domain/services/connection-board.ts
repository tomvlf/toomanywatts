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

export type ConnectionStatus = Readonly<{
	protocol: Protocol;
	state: ConnectionState;
	device: DeviceInfo | null;
	capabilities: DeviceCapabilities | null;
	control: ControlTarget | null;
	sample: SensorSample | null;
	attempt: number;
	error: string | null;
	since: Timestamp;
}>;

/** In-memory aggregate of live connections, one per protocol, plus their teardown. */
export function connectionBoard(clock: ClockPort) {
	const rows = new Map<Protocol, ConnectionStatus>();
	const teardowns = new Map<Protocol, () => void>();
	const listeners = new Set<(rows: ConnectionStatus[]) => void>();
	const list = () => [...rows.values()];
	return {
		list,
		get: (protocol: Protocol) => rows.get(protocol),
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
				...previous,
				...patch,
				since: (previous && previous.state === state ? previous.since : clock.now()) as Timestamp
			});
			for (const listener of listeners) listener(list());
		},
		track(protocol: Protocol, teardown: () => void) {
			teardowns.get(protocol)?.();
			teardowns.set(protocol, teardown);
		},
		release(protocol: Protocol) {
			teardowns.get(protocol)?.();
			teardowns.delete(protocol);
		},
		subscribe(listener: (rows: ConnectionStatus[]) => void) {
			listeners.add(listener);
			listener(list());
			return () => void listeners.delete(listener);
		}
	};
}
export type ConnectionBoard = ReturnType<typeof connectionBoard>;
