// SPDX-License-Identifier: Apache-2.0
import type { ID } from '$lib/shared-kernel/types';
import type { ControlMode, Protocol, SensorSample } from './model';
declare module '$lib/shared-kernel/events' {
	interface EventMap {
		/** A usable link, including one restored by the reconnector. */
		DeviceConnected: { id: ID; protocol: Protocol; name: string };
		/** A lost link can recover automatically; a user disconnect ends the session. */
		DeviceDisconnected: { id: ID; protocol: Protocol; reason: 'user' | 'lost'; detail: string };
		/** Raw notification rate; riding throttles what it renders and records. */
		SensorSample: { id: ID; protocol: Protocol; sample: SensorSample };
		/**
		 * A controller button went down, or its analog Gear Set position changed. Only the press
		 * edge is published; riding decides what it means for the ride.
		 */
		ControllerButton: { id: ID; protocol: Protocol; button: number; value: number };
		/** A gateway refused a validated target; the value is in application units, not wire counts. */
		ControlRejected: {
			id: ID;
			protocol: Protocol;
			mode: ControlMode;
			value: number;
			reason: string;
		};
	}
}
