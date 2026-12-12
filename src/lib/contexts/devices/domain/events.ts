import type { ID } from '$lib/shared-kernel/types';
import type { ControlMode, Protocol, SensorSample } from './model';
declare module '$lib/shared-kernel/events' {
	interface EventMap {
		DeviceConnected: { id: ID; protocol: Protocol; name: string };
		DeviceDisconnected: { id: ID; protocol: Protocol; reason: 'user' | 'lost'; detail: string };
		/** Raw notification rate; riding throttles what it renders and records. */
		SensorSample: { id: ID; protocol: Protocol; sample: SensorSample };
		ControlRejected: {
			id: ID;
			protocol: Protocol;
			mode: ControlMode;
			value: number;
			reason: string;
		};
	}
}
