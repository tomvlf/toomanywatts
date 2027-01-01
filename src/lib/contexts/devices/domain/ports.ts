// SPDX-License-Identifier: Apache-2.0
/**
 * @file The agreements this part of the app makes with the outside world. Each says what a Bluetooth
 * device, a clock or a list of known devices must be able to do. Tests use simple stand-ins that
 * keep the same agreements.
 */

import type { ClockPort, ID, Result } from '$lib/shared-kernel/types';
import type { SportId } from '$lib/shared-kernel/sports';
import type {
	Connection,
	ControllerPress,
	DeviceCapabilities,
	DeviceInfo,
	DeviceKind,
	HapticPattern,
	Protocol,
	SavedDevice,
	SensorSample
} from './model';
export type { ClockPort } from '$lib/shared-kernel/types';
export type {
	Connection,
	ControlMode,
	DeviceCapabilities,
	DeviceInfo,
	Protocol,
	SensorSample
} from './model';

/** A clock that can also wake the reconnector and the simulator later. */
export interface DeviceClock extends ClockPort {
	/** Schedule one callback after a delay in milliseconds and return its cancellation handle. */
	after(ms: number, run: () => void): () => void;
	/**
	 * Make now() move only forward for as long as a ride lasts, also when the phone sets its clock
	 * back; the returned function ends that. Absent on a clock that never goes back by itself.
	 */
	hold?(): () => void;
}
/** Narrow the browser picker to one kind of device or a name prefix; the user still chooses. */
export type ScanFilter = Readonly<{ kind?: DeviceKind; namePrefix?: string }>;
/** One live connection per gateway instance; every protocol implements this same port. */
export interface DeviceGateway {
	/** The language this gateway speaks. */
	readonly protocol: Protocol;
	/** Yields what the user picked in the browser prompt; never connects silently. */
	scan(filter?: ScanFilter): AsyncIterable<DeviceInfo>;
	/** True when connect() can open this device without a new pick; absent means it always can. */
	permitted?(deviceId: ID): Promise<boolean>;
	/** Open a selected or previously permitted device and report its negotiated capabilities. */
	connect(deviceId: ID): Promise<Result<Connection>>;
	/** Close intentionally without reporting a link loss to the reconnector. */
	disconnect(): Promise<void>;
	/** Listen at notification rate across reconnects until the returned unsubscribe is called. */
	onSample(listener: (sample: SensorSample) => void): () => void;
	/** Fires when the link drops without a user disconnect. */
	onDisconnect(listener: (reason: string) => void): () => void;
	/** Reports trouble that leaves the link up, such as a refused Start; null clears it. Absent when a gateway has none. */
	onNotice?(listener: (message: string | null) => void): () => void;
	/** Button presses from a controller, across reconnects; absent on gateways without buttons. */
	onButton?(listener: (press: ControllerPress) => void): () => void;
	/** Ask a controller to vibrate; absent on gateways without haptics, an error when refused. */
	haptic?(pattern: HapticPattern): Promise<Result<void>>;
	/** Request constant cycling power in watts; unsupported or rejected commands return errors. */
	setErgTarget(watts: number): Promise<Result<void>>;
	/** Request a percentage of resistance, independent of the trainer's native scale. */
	setResistance(level: number): Promise<Result<void>>;
	/** Simulate a signed cycling grade in percent, distinct from treadmill incline. */
	setSlope(grade: number): Promise<Result<void>>;
	/** Request treadmill speed in km/h only on explicit rider input, never as reconnect policy. */
	setSpeedTarget(kmh: number): Promise<Result<void>>;
	/** Request an explicit treadmill incline percentage within the device's advertised range. */
	setIncline(percent: number): Promise<Result<void>>;
	/** Project gateway features onto a sport without changing the link or sending commands. */
	capabilitiesFor(sport: SportId): DeviceCapabilities;
	/** Return the gateway's current feature report without a new discovery round trip. */
	getCapabilities(): DeviceCapabilities;
}
/** A device picked once for every supported kind, with the protocol detected on it. */
export type DetectedDevice = Readonly<{ device: DeviceInfo; protocol: Protocol }>;
/**
 * Opens one browser picker for every supported device, then reads what the picked one offers and
 * names the protocol to connect it with. Only called from a user gesture.
 */
export interface DeviceDetector {
	/** Let the rider pick a device, and find out what it is. */
	pick(): Promise<Result<DetectedDevice>>;
	/**
	 * Disconnect the GATT link of the last picked device when the connect was refused before
	 * the gateway adopted it, so a refused pick does not leak the browser link.
	 */
	release?(): void;
}

/** Find the session's shared gateway, or undefined for an unregistered protocol. */
export type GatewayLookup = (protocol: Protocol) => DeviceGateway | undefined;
/**
 * The devices remembered on this device (`devices.saved`), so a ride can reopen them without
 * the picker. Production: the IndexedDB repository over the store Persistence lends.
 */
export interface DeviceRegistry {
	/** Load local history independently of the browser's permission list. */
	list(): Promise<SavedDevice[]>;
	/** Insert or replace the last explicit connection details for a device ID. */
	save(device: SavedDevice): Promise<void>;
	/** Delete local metadata without affecting a live connection. */
	forget(id: ID): Promise<void>;
}

export { SimulatedTrainerGateway, ramp, type RideScript, type RunScript } from './simulator';
