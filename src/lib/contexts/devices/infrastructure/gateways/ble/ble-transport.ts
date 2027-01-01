// SPDX-License-Identifier: Apache-2.0
/**
 * @file The contract of the native BleTransport plugin and how the shell exposes it.
 * The Java side lives in android/; it moves raw GATT bytes only — every protocol codec
 * stays in TypeScript, exactly as on the web. No Capacitor import: the native shell
 * injects the plugin into the global, which keeps the web bundle free of the native
 * runtime (the same pattern as `recorder-plugin.ts`).
 */

import type { BleRequest } from './web-bluetooth';

/** Raw GATT payload as unsigned bytes; the bridge has no byte type, so arrays travel. */
export type BleTransportBytes = number[];

/** A device the native side picked or knows about; `id` is the Bluetooth address. */
export type BleTransportDevice = { id: string; name: string | null };

/** One discovered GATT service with the characteristics it exposes. */
export type BleTransportService = { uuid: string; characteristics: string[] };

/** Why the native side could not deliver. */
export type BleTransportFailure = {
	reason: 'cancelled' | 'refused' | 'unavailable' | 'timeout';
	message: string;
};

/** A native result: a value on success, a reasoned failure on error. */
export type BleTransportResult<T> =
	| { ok: true; value: T }
	| { ok: false; error: BleTransportFailure };

/** A characteristic notification or link loss pushed from the native side. */
export type BleTransportNotification = {
	id: string;
	service: string;
	characteristic: string;
	bytes: BleTransportBytes;
};

/** One characteristic of one device. */
export type BleTransportPlace = { id: string; service: string; characteristic: string };

/**
 * The native Bluetooth transport. Every method takes one object: that is all the bridge hands over.
 * tests/agentic/android-plugins.test.ts compares this with the Java side.
 * The Android shell puts it in `Capacitor.Plugins`.
 */
export interface BleTransportPlugin {
	/** Whether the phone has a Bluetooth adapter at all. */
	isSupported(): Promise<{ supported: boolean }>;
	/** Ask for the Bluetooth permissions explicitly, from a user gesture. */
	requestPermissions(): Promise<{ granted: boolean }>;
	/** Scan and show the native picker; resolves with the chosen device or a cancellation. */
	pickDevice(options: BleRequest): Promise<BleTransportResult<BleTransportDevice>>;
	/** Known devices without a picker: bonded devices plus ones picked this session. */
	listDevices(): Promise<{ devices: BleTransportDevice[] }>;
	/** Open the GATT link to a device. */
	connect(options: { id: string }): Promise<BleTransportResult<undefined>>;
	/** Release the GATT link; a later `disconnect` event reports the loss. */
	disconnect(options: { id: string }): Promise<void>;
	/** The full GATT table of a connected device; the adapter caches it per connection. */
	discover(options: { id: string }): Promise<BleTransportResult<{ services: BleTransportService[] }>>;
	/** Read one characteristic's current value. */
	read(options: BleTransportPlace): Promise<BleTransportResult<{ bytes: BleTransportBytes }>>;
	/** Write one characteristic; `withResponse` asks for GATT write confirmation. */
	write(
		options: BleTransportPlace & { bytes: BleTransportBytes; withResponse: boolean }
	): Promise<BleTransportResult<undefined>>;
	/** Enable notifications for one characteristic. */
	startNotifications(options: BleTransportPlace): Promise<BleTransportResult<undefined>>;
	/** Disable notifications for one characteristic. */
	stopNotifications(options: BleTransportPlace): Promise<BleTransportResult<undefined>>;
	/** Raw bytes arriving from a characteristic; resolves to a handle that removes the listener. */
	addListener(
		event: 'notification',
		listener: (event: BleTransportNotification) => void
	): Promise<{ remove(): void }>;
	/** The link to a device dropped; resolves to a handle that removes the listener. */
	addListener(
		event: 'disconnect',
		listener: (event: { id: string }) => void
	): Promise<{ remove(): void }>;
}

/** The plugin injected by a native shell, or undefined in a plain browser. */
export function bleTransportPlugin(global: unknown = globalThis): BleTransportPlugin | undefined {
	return (global as {
		Capacitor?: { Plugins?: { BleTransport?: BleTransportPlugin } };
	}).Capacitor?.Plugins?.BleTransport;
}
