// SPDX-License-Identifier: Apache-2.0
import type {
	BleApi,
	BleCharacteristic,
	BleDevice,
	BleRequest,
	BleServer,
	BleService
} from '../gateways/ble/web-bluetooth';

/** Scripted GATT peripheral for hardware-free gateway tests. */
export class FakeCharacteristic extends EventTarget implements BleCharacteristic {
	value?: DataView;
	readonly writes: Uint8Array[] = [];
	notifying = false;
	/** Configure a static read value and optional per-write script returning zero or more replies. */
	constructor(
		private readonly readable?: Uint8Array,
		private readonly reply?: (request: Uint8Array) => Uint8Array | Uint8Array[] | undefined
	) {
		super();
	}
	/** Copy fixture bytes on each read or mimic a characteristic without read support. */
	async readValue() {
		if (!this.readable) throw new DOMException('Not readable.', 'NotSupportedError');
		return new DataView(this.readable.slice().buffer);
	}
	/** Record the request bytes and defer scripted indications so the gateway sees asynchronous I/O. */
	async writeValue(value: BufferSource) {
		const request = new Uint8Array(value as Uint8Array).slice();
		this.writes.push(request);
		const replies = this.reply?.(request);
		if (replies) queueMicrotask(() => [replies].flat().forEach((reply) => this.push(reply)));
	}
	/** Record subscription setup for assertions without generating unsolicited measurements. */
	async startNotifications() {
		this.notifying = true;
		return this;
	}
	/** Inject a notification synchronously; registered listeners read the event target's value. */
	push(bytes: Uint8Array | number[]) {
		this.value = new DataView(Uint8Array.from(bytes).buffer);
		this.dispatchEvent(new Event('characteristicvaluechanged'));
	}
}

/** Reusable peripheral whose service and characteristic UUIDs are supplied by each gateway test. */
export class FakeDevice extends EventTarget implements BleDevice {
	readonly gatt: BleServer;
	failConnect: string | null = null;
	/** Keep the server and its characteristics stable across reconnects to expose stale listeners. */
	constructor(
		readonly id: string,
		readonly name: string,
		readonly services: Record<string, Record<string, FakeCharacteristic>>
	) {
		super();
		let connected = false;
		this.gatt = {
			/** Expose link state independently of characteristic subscriptions. */
			get connected() {
				return connected;
			},
			/** Reject with a browser-style network error while failConnect is set. */
			connect: async () => {
				if (this.failConnect) throw new DOMException(this.failConnect, 'NetworkError');
				connected = true;
				return this.gatt;
			},
			/** Close quietly; only drop simulates an unsolicited disconnect event. */
			disconnect() {
				connected = false;
			},
			/** Resolve fixture services by UUID, raising NotFoundError for absent profiles. */
			async getPrimaryService(uuid: string): Promise<BleService> {
				const characteristics = services[uuid];
				if (!characteristics) throw new DOMException(`No service ${uuid}.`, 'NotFoundError');
				return {
					/** Mirror discovery failures used to distinguish optional GATT characteristics. */
					async getCharacteristic(id: string) {
						const found = characteristics[id];
						if (!found) throw new DOMException(`No characteristic ${id}.`, 'NotFoundError');
						return found;
					}
				};
			}
		};
	}
	/** Simulates the trainer going out of range. */
	drop() {
		this.gatt.disconnect();
		this.dispatchEvent(new Event('gattserverdisconnected'));
	}
}

/** Supply a deterministic chooser, request log and permitted-device list for BLE gateway tests. */
export function fakeBluetooth(devices: FakeDevice[]) {
	const requests: BleRequest[] = [];
	let cancelled = false;
	const api: BleApi = {
		/** Record filters without applying them; select the first fixture unless cancelled or empty. */
		async requestDevice(options) {
			requests.push(options);
			if (cancelled || !devices[0])
				throw new DOMException('User cancelled the requestDevice() chooser.', 'NotFoundError');
			return devices[0];
		},
		/** Let reconnect tests resolve any supplied ID without another picker request. */
		getDevices: async () => devices
	};
	return {
		api,
		requests,
		/** Make subsequent chooser calls reject while leaving existing permissions intact. */
		cancel() {
			cancelled = true;
		}
	};
}
