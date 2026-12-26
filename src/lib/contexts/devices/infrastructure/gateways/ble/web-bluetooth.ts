// SPDX-License-Identifier: Apache-2.0
/**
 * @file A thin layer over the browser's Bluetooth, so that the rest of the code can be tested without a
 * device.
 */

/** The few Web Bluetooth types the gateways use; the DOM lib does not ship them. */
export interface BleCharacteristic extends EventTarget {
	/** The last value received. */
	readonly value?: DataView;
	/** Fetch a feature or range value rather than waiting for a notification. */
	readValue(): Promise<DataView>;
	/** Legacy write path for browsers without an explicit response method. */
	writeValue(value: BufferSource): Promise<void>;
	/** Await GATT write confirmation, which is distinct from a trainer command reply. */
	writeValueWithResponse?(value: BufferSource): Promise<void>;
	/** Enable characteristicvaluechanged delivery for control replies or measurements. */
	startNotifications(): Promise<BleCharacteristic>;
}
/**
 * The slice of the Web Bluetooth API the gateways use, typed here so tests can script it.
 * One GATT service of a connected device.
 */
export interface BleService {
	/** Resolve a characteristic within this service; absent UUIDs reject with NotFoundError. */
	getCharacteristic(uuid: string): Promise<BleCharacteristic>;
}
/** A device's GATT server: the link the profiles talk over. */
export interface BleServer {
	/** Whether the link is up. */
	readonly connected: boolean;
	/** Establish the GATT link before the profile attempts service discovery. */
	connect(): Promise<BleServer>;
	/** Release the browser link, which may also dispatch a disconnect event. */
	disconnect(): void;
	/** Discover a service accessible under the device's chooser grant. */
	getPrimaryService(uuid: string): Promise<BleService>;
}
/** A device the browser picker returned or still permits; it fires `gattserverdisconnected`. */
export interface BleDevice extends EventTarget {
	/** The browser's own name for the device. */
	readonly id: string;
	/** The name the maker gave it. */
	readonly name?: string;
	/** The link to the device; missing when the browser does not allow it. */
	readonly gatt?: BleServer;
}
/**
 * Picker options: a device matching any filter is offered; optional services may be used
 * after connecting.
 */
export type BleRequest = Readonly<{
	/** Which devices the list shows. */
	filters: readonly Readonly<{ services?: readonly string[]; namePrefix?: string }>[];
	/** Services the app may also use afterwards. */
	optionalServices?: readonly string[];
}>;
/** `navigator.bluetooth`, or a scripted stand-in in tests. Absent when the browser has none. */
export interface BleApi {
	/** Prompt from a user gesture; cancellation rejects rather than returning an empty handle. */
	requestDevice(options: BleRequest): Promise<BleDevice>;
	/** Enumerate prior grants without prompting, when supported by the browser. */
	getDevices?(): Promise<BleDevice[]>;
}

/** Shown when this browser has no Web Bluetooth; the app still works without sensors. */
export const UNSUPPORTED =
	'Web Bluetooth is unavailable. Use Chrome, Edge, Opera, Brave or Samsung Internet over HTTPS.';

/** Expands a 16-bit Bluetooth SIG alias to the full 128-bit UUID string. */
export const uuid = (alias: number | string) =>
	typeof alias === 'string'
		? alias.toLowerCase()
		: `0000${alias.toString(16).padStart(4, '0')}-0000-1000-8000-00805f9b34fb`;

/** Defer browser access until needed, returning undefined in unsupported or non-DOM runtimes. */
export const browserBluetooth = (): BleApi | undefined =>
	typeof navigator === 'undefined'
		? undefined
		: (navigator as Navigator & { bluetooth?: BleApi }).bluetooth;

/** Borrow only the view's byte window; absent data becomes an empty packet for codec validation. */
export const bytesOf = (view: DataView | undefined) =>
	view ? new Uint8Array(view.buffer, view.byteOffset, view.byteLength) : new Uint8Array();

/** Subscribes to notifications and returns an unsubscribe that the session calls on close. */
export async function notify(
	characteristic: BleCharacteristic,
	listener: (bytes: Uint8Array) => void
): Promise<() => void> {
	/** Prefer the notifying target's current value, falling back to the subscribed characteristic. */
	const handle = (event: Event) =>
		listener(bytesOf((event.target as BleCharacteristic | null)?.value ?? characteristic.value));
	// Install before enabling notifications so an immediate first measurement is not missed.
	characteristic.addEventListener('characteristicvaluechanged', handle);
	await characteristic.startNotifications();
	return () => characteristic.removeEventListener('characteristicvaluechanged', handle);
}

/** Prefer confirmed GATT writes and let the command channel translate transport rejections. */
export const write = (characteristic: BleCharacteristic, bytes: Uint8Array) =>
	characteristic.writeValueWithResponse
		? characteristic.writeValueWithResponse(bytes as Uint8Array<ArrayBuffer>)
		: characteristic.writeValue(bytes as Uint8Array<ArrayBuffer>);
