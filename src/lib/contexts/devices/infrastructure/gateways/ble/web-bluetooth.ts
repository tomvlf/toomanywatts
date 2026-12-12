/** The few Web Bluetooth types the gateways use; the DOM lib does not ship them. */
export interface BleCharacteristic extends EventTarget {
	readonly value?: DataView;
	readValue(): Promise<DataView>;
	writeValue(value: BufferSource): Promise<void>;
	writeValueWithResponse?(value: BufferSource): Promise<void>;
	startNotifications(): Promise<BleCharacteristic>;
}
export interface BleService {
	getCharacteristic(uuid: string): Promise<BleCharacteristic>;
}
export interface BleServer {
	readonly connected: boolean;
	connect(): Promise<BleServer>;
	disconnect(): void;
	getPrimaryService(uuid: string): Promise<BleService>;
}
export interface BleDevice extends EventTarget {
	readonly id: string;
	readonly name?: string;
	readonly gatt?: BleServer;
}
export type BleRequest = Readonly<{
	filters: readonly Readonly<{ services?: readonly string[]; namePrefix?: string }>[];
	optionalServices?: readonly string[];
}>;
export interface BleApi {
	requestDevice(options: BleRequest): Promise<BleDevice>;
	getDevices?(): Promise<BleDevice[]>;
}

export const UNSUPPORTED =
	'Web Bluetooth is unavailable. Use Chrome, Edge, Opera, Brave or Samsung Internet over HTTPS.';

/** Expands a 16-bit Bluetooth SIG alias to the full 128-bit UUID string. */
export const uuid = (alias: number | string) =>
	typeof alias === 'string'
		? alias.toLowerCase()
		: `0000${alias.toString(16).padStart(4, '0')}-0000-1000-8000-00805f9b34fb`;

export const browserBluetooth = (): BleApi | undefined =>
	typeof navigator === 'undefined'
		? undefined
		: (navigator as Navigator & { bluetooth?: BleApi }).bluetooth;

export const bytesOf = (view: DataView | undefined) =>
	view ? new Uint8Array(view.buffer, view.byteOffset, view.byteLength) : new Uint8Array();

/** Subscribes to notifications and returns an unsubscribe that the session calls on close. */
export async function notify(
	characteristic: BleCharacteristic,
	listener: (bytes: Uint8Array) => void
): Promise<() => void> {
	const handle = (event: Event) =>
		listener(bytesOf((event.target as BleCharacteristic | null)?.value ?? characteristic.value));
	characteristic.addEventListener('characteristicvaluechanged', handle);
	await characteristic.startNotifications();
	return () => characteristic.removeEventListener('characteristicvaluechanged', handle);
}

export const write = (characteristic: BleCharacteristic, bytes: Uint8Array) =>
	characteristic.writeValueWithResponse
		? characteristic.writeValueWithResponse(bytes as Uint8Array<ArrayBuffer>)
		: characteristic.writeValue(bytes as Uint8Array<ArrayBuffer>);
