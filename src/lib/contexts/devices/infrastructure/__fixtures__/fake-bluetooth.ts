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
	constructor(
		private readonly readable?: Uint8Array,
		private readonly reply?: (request: Uint8Array) => Uint8Array | Uint8Array[] | undefined
	) {
		super();
	}
	async readValue() {
		if (!this.readable) throw new DOMException('Not readable.', 'NotSupportedError');
		return new DataView(this.readable.slice().buffer);
	}
	async writeValue(value: BufferSource) {
		const request = new Uint8Array(value as Uint8Array).slice();
		this.writes.push(request);
		const replies = this.reply?.(request);
		if (replies) queueMicrotask(() => [replies].flat().forEach((reply) => this.push(reply)));
	}
	async startNotifications() {
		this.notifying = true;
		return this;
	}
	push(bytes: Uint8Array | number[]) {
		this.value = new DataView(Uint8Array.from(bytes).buffer);
		this.dispatchEvent(new Event('characteristicvaluechanged'));
	}
}

export class FakeDevice extends EventTarget implements BleDevice {
	readonly gatt: BleServer;
	failConnect: string | null = null;
	constructor(
		readonly id: string,
		readonly name: string,
		readonly services: Record<string, Record<string, FakeCharacteristic>>
	) {
		super();
		let connected = false;
		this.gatt = {
			get connected() {
				return connected;
			},
			connect: async () => {
				if (this.failConnect) throw new DOMException(this.failConnect, 'NetworkError');
				connected = true;
				return this.gatt;
			},
			disconnect() {
				connected = false;
			},
			async getPrimaryService(uuid: string): Promise<BleService> {
				const characteristics = services[uuid];
				if (!characteristics) throw new DOMException(`No service ${uuid}.`, 'NotFoundError');
				return {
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

export function fakeBluetooth(devices: FakeDevice[]) {
	const requests: BleRequest[] = [];
	let cancelled = false;
	const api: BleApi = {
		async requestDevice(options) {
			requests.push(options);
			if (cancelled || !devices[0])
				throw new DOMException('User cancelled the requestDevice() chooser.', 'NotFoundError');
			return devices[0];
		},
		getDevices: async () => devices
	};
	return {
		api,
		requests,
		cancel() {
			cancelled = true;
		}
	};
}
