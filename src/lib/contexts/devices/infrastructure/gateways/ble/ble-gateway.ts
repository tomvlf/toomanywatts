import { ok, err, type ID, type Result } from '$lib/shared-kernel/types';
import type { SportRegistry } from '$lib/shared-kernel/sports';
import type {
	ControlMode,
	DeviceCapabilities,
	DeviceInfo,
	DeviceKind,
	Protocol,
	SensorSample
} from '../../../domain/model';
import { capabilitiesFor, controlTarget, sensorSample } from '../../../domain/model';
import type { DeviceClock, DeviceGateway, ScanFilter } from '../../../domain/ports';
import {
	UNSUPPORTED,
	browserBluetooth,
	type BleApi,
	type BleDevice,
	type BleServer
} from './web-bluetooth';

export type Readings = Partial<Record<'power' | 'cadence' | 'speed' | 'hr', number | null>>;
/** The protocol-specific part of one live GATT connection. */
export type Session = Readonly<{
	capabilities: DeviceCapabilities;
	control: Partial<Record<ControlMode, (value: number) => Promise<Result<void>>>>;
	close(): void;
}>;
export type BleProfile = Readonly<{
	protocol: Protocol;
	kind: DeviceKind;
	/** Picker filter: a device advertising any of these services is offered. */
	services: readonly string[];
	/** Narrows the picker to devices whose name starts with one of these. */
	namePrefixes?: readonly string[];
	optionalServices?: readonly string[];
	/** What the protocol can do before a device reports its own features. */
	capabilities: DeviceCapabilities;
	open(
		server: BleServer,
		emit: (readings: Readings) => void,
		clock: DeviceClock
	): Promise<Result<Session>>;
}>;
export const CONNECT_TIMEOUT_MS = 20000;
const LOST = 'The Bluetooth link was lost.';
export type BleDeps = {
	clock: DeviceClock;
	bluetooth?: () => BleApi | undefined;
	registry?: SportRegistry;
};

/**
 * Shared Web Bluetooth lifecycle: browser picker, GATT connect with timeout, drop detection and
 * listener fan-out. Reconnect policy and connection state stay in the domain.
 */
export function bleGateway(
	profile: BleProfile,
	{ clock, bluetooth = browserBluetooth, registry }: BleDeps
): DeviceGateway {
	const known = new Map<ID, BleDevice>();
	const watched = new WeakSet<BleDevice>();
	const samples = new Set<(sample: SensorSample) => void>();
	const drops = new Set<(reason: string) => void>();
	let device: BleDevice | null = null;
	let session: Session | null = null;
	let closing = false;
	const emit = (readings: Readings) => {
		const sample = sensorSample(clock.now(), readings);
		for (const listener of samples) listener(sample);
	};
	const info = (picked: BleDevice): DeviceInfo => ({
		id: picked.id as ID,
		name: picked.name || 'Unnamed device',
		kind: profile.kind,
		protocols: [profile.protocol]
	});
	function watch(picked: BleDevice) {
		if (watched.has(picked)) return;
		watched.add(picked);
		picked.addEventListener('gattserverdisconnected', () => {
			if (picked !== device || closing || !session) return;
			session.close();
			session = null;
			for (const listener of drops) listener(LOST);
		});
	}
	async function find(id: ID) {
		const cached = known.get(id);
		if (cached) return cached;
		const permitted =
			(await bluetooth()
				?.getDevices?.()
				.catch(() => [])) ?? [];
		const match = permitted.find((item) => item.id === id);
		if (match) known.set(id, match);
		return match;
	}
	async function open(picked: BleDevice): Promise<Result<Session>> {
		const gatt = picked.gatt;
		if (!gatt) return err('This device has no GATT server.');
		const opened = new Promise<Result<Session>>((resolve) => {
			const cancel = clock.after(CONNECT_TIMEOUT_MS, () => resolve(err('Connecting timed out.')));
			gatt
				.connect()
				.then((server) => profile.open(server, emit, clock))
				.then(resolve, (reason: unknown) => resolve(err(failure(reason))))
				.finally(cancel);
		});
		const result = await opened;
		if (!result.ok && gatt.connected) gatt.disconnect();
		return result;
	}
	const control =
		(mode: ControlMode) =>
		async (value: number): Promise<Result<void>> => {
			if (!session) return err('No trainer is connected.');
			const command = session.control[mode];
			if (!command) return err(`This device does not support ${mode} control.`);
			const target = controlTarget(mode, value);
			return target.ok ? command(target.value.value) : target;
		};
	return {
		protocol: profile.protocol,
		async *scan(filter?: ScanFilter) {
			const api = bluetooth();
			if (!api) throw new Error(UNSUPPORTED);
			const prefixes = filter?.namePrefix ? [filter.namePrefix] : (profile.namePrefixes ?? [null]);
			const picked = await api.requestDevice({
				filters: profile.services.flatMap((service) =>
					prefixes.map((namePrefix) => ({
						services: [service],
						...(namePrefix ? { namePrefix } : {})
					}))
				),
				optionalServices: profile.optionalServices ?? []
			});
			known.set(picked.id as ID, picked);
			yield info(picked);
		},
		async connect(deviceId) {
			if (!bluetooth()) return err(UNSUPPORTED);
			const picked = await find(deviceId);
			if (!picked) return err('Pick the device again; the browser has not granted access to it.');
			if (device && device !== picked) await this.disconnect();
			session?.close();
			session = null;
			closing = false;
			device = picked;
			watch(picked);
			const result = await open(picked);
			if (!result.ok) return result;
			session = result.value;
			return ok({
				device: info(picked),
				protocol: profile.protocol,
				capabilities: session.capabilities
			});
		},
		async disconnect() {
			closing = true;
			session?.close();
			session = null;
			if (device?.gatt?.connected) device.gatt.disconnect();
			device = null;
		},
		onSample(listener) {
			samples.add(listener);
			return () => samples.delete(listener);
		},
		onDisconnect(listener) {
			drops.add(listener);
			return () => drops.delete(listener);
		},
		setErgTarget: control('erg'),
		setResistance: control('resistance'),
		setSlope: control('slope'),
		setSpeedTarget: control('speed'),
		setIncline: control('incline'),
		capabilitiesFor: (sport) =>
			capabilitiesFor(session?.capabilities ?? profile.capabilities, sport, registry),
		getCapabilities: () => session?.capabilities ?? profile.capabilities
	};
}

export const failure = (reason: unknown) =>
	reason instanceof Error ? reason.message || reason.name : 'The device could not be reached.';
