// SPDX-License-Identifier: Apache-2.0
/**
 * @file The native side of Web Bluetooth: the same interfaces the web gateways speak,
 * implemented over the `BleTransport` plugin. Every protocol gateway, the detector, the
 * command channel and the byte codecs therefore run unchanged on Android — the plugin
 * moves raw GATT bytes only. Notifications re-enter as `characteristicvaluechanged`
 * events with a fresh `DataView`, so the shared `notify()` helper works unmodified.
 */

import {
	uuid,
	type BleApi,
	type BleCharacteristic,
	type BleDevice,
	type BleRequest,
	type BleServer,
	type BleService
} from './web-bluetooth';
import type {
	BleTransportBytes,
	BleTransportDevice,
	BleTransportPlugin,
	BleTransportResult
} from './ble-transport';

/** One routing key per characteristic, normalized like the plugin's UUIDs. */
const key = (id: string, service: string, characteristic: string) =>
	`${id}|${service.toLowerCase()}|${characteristic.toLowerCase()}`;

/** Wrap raw bridge bytes in the view the web interfaces expose. */
const toDataView = (bytes: BleTransportBytes): DataView =>
	new DataView(new Uint8Array(bytes).buffer);

/** Unwrap a buffer source the way the web write helpers pass it: a byte view. */
const toBytes = (value: BufferSource): BleTransportBytes => {
	const view = ArrayBuffer.isView(value)
		? new Uint8Array(value.buffer, value.byteOffset, value.byteLength)
		: new Uint8Array(value);
	return Array.from(view);
};

/** Unwrap a native result or throw its message, like a browser promise rejection. */
const unwrap = <T>(result: BleTransportResult<T>): T => {
	if (!result.ok) throw new Error(result.error.message);
	return result.value;
};

/** What the browser throws for a service or characteristic that a device does not have. */
const notFound = (what: string) =>
	new DOMException(`${what} not found on this device.`, 'NotFoundError');

/**
 * Run the calls to one device one after the other. Android refuses a second one while the first
 * still waits for its answer, where a browser lets it wait.
 */
class Turns {
	private last: Promise<unknown> = Promise.resolve();
	/** Wait for the earlier calls, whatever became of them, and then run this one. */
	take<T>(run: () => Promise<T>): Promise<T> {
		const mine = this.last.then(run, run);
		this.last = mine;
		return mine;
	}
}

/** One GATT characteristic; notifications arrive through the plugin's event stream. */
class NativeCharacteristic extends EventTarget implements BleCharacteristic {
	value?: DataView;

	constructor(
		private readonly plugin: BleTransportPlugin,
		private readonly turns: Turns,
		private readonly deviceId: string,
		readonly service: string,
		readonly characteristic: string
	) {
		super();
	}

	/** Where this characteristic is, as the plugin wants to hear it. */
	private get place() {
		return { id: this.deviceId, service: this.service, characteristic: this.characteristic };
	}

	/** @internal Deliver raw bytes as the web interface expects: value first, then the event. */
	deliver(bytes: BleTransportBytes): void {
		this.value = toDataView(bytes);
		this.dispatchEvent(new Event('characteristicvaluechanged'));
	}

	/** Fetch the characteristic's current value; absent data rejects like the web API. */
	async readValue(): Promise<DataView> {
		const result = await this.turns.take(() => this.plugin.read(this.place));
		this.value = toDataView(unwrap(result).bytes);
		return this.value;
	}

	/** Legacy write without GATT confirmation, matching the web characteristic. */
	writeValue(value: BufferSource): Promise<void> {
		return this.write(value, false);
	}

	/** Write and await the GATT confirmation, distinct from a trainer's command reply. */
	writeValueWithResponse(value: BufferSource): Promise<void> {
		return this.write(value, true);
	}

	/** Forward raw bytes to the plugin in the requested confirmation mode. */
	private async write(value: BufferSource, withResponse: boolean): Promise<void> {
		unwrap(
			await this.turns.take(() =>
				this.plugin.write({ ...this.place, bytes: toBytes(value), withResponse })
			)
		);
	}

	/** Enable plugin notifications; subsequent packets arrive as change events. */
	async startNotifications(): Promise<BleCharacteristic> {
		unwrap(
			await this.turns.take(() => this.plugin.startNotifications(this.place))
		);
		return this;
	}
}

/** One discovered GATT service; characteristic lookup is a pure cache lookup. */
class NativeService implements BleService {
	constructor(private readonly characteristics: ReadonlyMap<string, NativeCharacteristic>) {}

	/** Resolve a characteristic from the discovered table; absent UUIDs reject. */
	async getCharacteristic(uuidAlias: string): Promise<BleCharacteristic> {
		const wanted = uuid(uuidAlias);
		const characteristic = this.characteristics.get(wanted);
		if (!characteristic) throw notFound(`Characteristic ${wanted}`);
		return characteristic;
	}
}

/** The GATT link to one device; the service table is discovered once per connection. */
class NativeServer implements BleServer {
	connected = false;
	private table: Map<string, NativeService> | null = null;
	private turns = new Turns();

	constructor(
		private readonly plugin: BleTransportPlugin,
		private readonly device: NativeDevice,
		private readonly characteristics: Map<string, NativeCharacteristic>
	) {}

	/** Open the GATT link and reset the discovered table for the new connection. */
	async connect(): Promise<BleServer> {
		this.table = null;
		this.turns = new Turns();
		unwrap(await this.plugin.connect({ id: this.device.id }));
		this.connected = true;
		return this;
	}

	/** Release the link without reporting a loss to ride logic, like the browser does. */
	disconnect(): void {
		this.connected = false;
		this.table = null;
		void this.plugin.disconnect({ id: this.device.id }).catch(() => undefined);
		this.device.notifyDisconnected();
	}

	/** Resolve a service from the discovered table; absent UUIDs reject with NotFound style. */
	async getPrimaryService(uuidAlias: string): Promise<BleService> {
		const wanted = uuid(uuidAlias);
		const service = (await this.services()).get(wanted);
		if (!service) throw notFound(`Service ${wanted}`);
		return service;
	}

	/** Discover the GATT table once per connection and cache it for pure lookups. */
	private async services(): Promise<Map<string, NativeService>> {
		if (!this.table) {
			const { services } = unwrap(
				await this.turns.take(() => this.plugin.discover({ id: this.device.id }))
			);
			this.table = new Map(
				services.map((entry) => {
					const characteristics = new Map(
						entry.characteristics.map((characteristic) => {
							const handle = new NativeCharacteristic(
								this.plugin,
								this.turns,
								this.device.id,
								entry.uuid,
								characteristic
							);
							this.characteristics.set(
								key(this.device.id, entry.uuid, characteristic),
								handle
							);
							return [uuid(characteristic), handle] as const;
						})
					);
					return [uuid(entry.uuid), new NativeService(characteristics)] as const;
				})
			);
		}
		return this.table;
	}
}

/** A picked or known device; link loss arrives as the web `gattserverdisconnected` event. */
class NativeDevice extends EventTarget implements BleDevice {
	readonly gatt: NativeServer;

	constructor(
		plugin: BleTransportPlugin,
		readonly id: string,
		readonly name?: string,
		characteristics?: Map<string, NativeCharacteristic>
	) {
		super();
		this.gatt = new NativeServer(plugin, this, characteristics ?? new Map());
	}

	/** @internal Mark the link down and tell listeners, like the browser does. */
	notifyDisconnected(): void {
		this.gatt.connected = false;
		this.dispatchEvent(new Event('gattserverdisconnected'));
	}
}

/** The `BleApi` implementation over the plugin; devices and characteristics stay identifiable. */
class NativeBleApi implements BleApi {
	private readonly devices = new Map<string, NativeDevice>();
	private readonly characteristics = new Map<string, NativeCharacteristic>();
	private readonly ready: Promise<void>;

	constructor(private readonly plugin: BleTransportPlugin) {
		this.ready = this.installListeners();
	}

	/** Route plugin events to the matching characteristic or device before other calls. */
	private async installListeners(): Promise<void> {
		await this.plugin.addListener('notification', (event) => {
			this.characteristics
				.get(key(event.id, event.service, event.characteristic))
				?.deliver(event.bytes);
		});
		await this.plugin.addListener('disconnect', (event) => {
			this.devices.get(event.id)?.notifyDisconnected();
		});
	}

	/** Check the adapter, ask permission, then show the native picker like the web chooser. */
	async requestDevice(options: BleRequest): Promise<BleDevice> {
		await this.ready;
		const { supported } = await this.plugin.isSupported();
		if (!supported) throw new Error('Bluetooth is unavailable on this device.');
		const { granted } = await this.plugin.requestPermissions();
		if (!granted) throw new Error('Bluetooth permission was denied.');
		return this.device(unwrap(await this.plugin.pickDevice(options)));
	}

	/** List bonded and picked devices without prompting, for picker-less reconnects. */
	async getDevices(): Promise<BleDevice[]> {
		await this.ready;
		const { devices } = await this.plugin.listDevices();
		return devices.map((entry) => this.device(entry));
	}

	/** Intern the device handles so identity stays stable across resolver calls. */
	private device(info: BleTransportDevice): NativeDevice {
		let device = this.devices.get(info.id);
		if (!device) {
			device = new NativeDevice(
				this.plugin,
				info.id,
				info.name ?? undefined,
				this.characteristics
			);
			this.devices.set(info.id, device);
		}
		return device;
	}
}

/**
 * A resolver like `browserBluetooth`, but backed by the native plugin: the devices
 * context receives it as its `bluetooth` dependency and every gateway works unchanged.
 * The API object is created once, so device identity is stable across calls.
 */
export function nativeBluetooth(plugin: BleTransportPlugin): () => BleApi {
	let api: NativeBleApi | undefined;
	return () => (api ??= new NativeBleApi(plugin));
}
