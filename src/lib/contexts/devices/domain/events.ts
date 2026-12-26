// SPDX-License-Identifier: Apache-2.0
/**
 * @file The messages this part of the app sends out: connected, disconnected, a reading, a button press,
 * a refused request.
 */

import type { ID } from '$lib/shared-kernel/types';
import type { ControlMode, Protocol, SensorSample } from './model';
declare module '$lib/shared-kernel/events' {
	/** Adds these messages to the app's message board. */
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
			/** The device that refused. */
			id: ID;
			/** How the app talks to it. */
			protocol: Protocol;
			/** What was asked: power, resistance, slope, speed or incline. */
			mode: ControlMode;
			/** The number that was asked. */
			value: number;
			/** Why it was refused, in words for the rider. */
			reason: string;
		};
	}
}
