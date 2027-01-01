// SPDX-License-Identifier: Apache-2.0
/**
 * @file Everything that is the same for all Bluetooth devices: choosing, connecting, noticing a lost link
 * and passing on readings. What differs per kind of device is in its "profile".
 */

import { ok, err, type ID, type Result } from '$lib/shared-kernel/types';
import type { SportRegistry } from '$lib/shared-kernel/sports';
import type {
	ControllerPress,
	ControlMode,
	DeviceCapabilities,
	DeviceInfo,
	DeviceKind,
	HapticPattern,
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

/** One decoded packet in application units; emit timestamps it and fills missing channels with null. */
export type Readings = Partial<Record<'power' | 'cadence' | 'speed' | 'hr', number | null>>;
/** The protocol-specific part of one live GATT connection. */
export type Session = Readonly<{
	/** What this device can measure and do. */
	capabilities: DeviceCapabilities;
	/** The ways it can be steered, each with the function that asks for it. */
	control: Partial<Record<ControlMode, (value: number) => Promise<Result<void>>>>;
	/** Play a vibration on a controller; absent when the device has no haptics. */
	haptic?(pattern: HapticPattern): Promise<Result<void>>;
	/** Release profile subscriptions; the shared gateway owns the underlying GATT disconnect. */
	close(): void;
}>;
/**
 * Everything that differs between Bluetooth protocols: the picker services, the device kind,
 * the capabilities and how to open the link and decode its notifications. One shared gateway
 * (`bleGateway`) runs every profile.
 */
export type BleProfile = Readonly<{
	/** The language of the device. */
	protocol: Protocol;
	/** What it is to the rider. */
	kind: DeviceKind;
	/** Picker filter: a device advertising any of these services is offered. */
	services: readonly string[];
	/** Narrows the picker to devices whose name starts with one of these. */
	namePrefixes?: readonly string[];
	/** Services that are used when the device has them. */
	optionalServices?: readonly string[];
	/** What the protocol can do before a device reports its own features. */
	capabilities: DeviceCapabilities;
	/**
	 * Discover characteristics and attach the session's packet handlers on an already open server.
	 * `notice` reports trouble the rider should see while the link stays up; null clears it.
	 */
	open(
		server: BleServer,
		emit: (readings: Readings) => void,
		clock: DeviceClock,
		notice: (message: string | null) => void,
		/** Controller button presses; only controller profiles call it. */
		press: (press: ControllerPress) => void
	): Promise<Result<Session>>;
}>;
/** Give up on a GATT connection after 20 s instead of waiting on the browser indefinitely. */
export const CONNECT_TIMEOUT_MS = 20000;
/** A Web Bluetooth gateway, plus what the shared detector needs to hand it a picked device. */
export type BleGateway = DeviceGateway &
	/** The device's own rules, and a way to take over a device that was picked elsewhere. */
	Readonly<{ profile: BleProfile; adopt(device: BleDevice): void }>;
/** Picker filters for a profile: each combines one advertised service with one name prefix. */
export const pickerFilters = (profile: BleProfile, namePrefix?: string) => {
	const prefixes = namePrefix ? [namePrefix] : (profile.namePrefixes ?? [null]);
	return profile.services.flatMap((service) =>
		prefixes.map((prefix) => ({ services: [service], ...(prefix ? { namePrefix: prefix } : {}) }))
	);
};
/** What the rider reads when the link drops. */
const LOST = 'The Bluetooth link was lost.';
/**
 * What a Bluetooth gateway needs from outside: a clock for timeouts, the Web Bluetooth API
 * and the sport registry.
 */
export type BleDeps = {
	/** The time, and a way to wait. */
	clock: DeviceClock;
	/** Resolve Web Bluetooth lazily, or supply a scripted adapter for gateway tests. */
	bluetooth?: () => BleApi | undefined;
	/** The known sports. */
	registry?: SportRegistry;
};

/**
 * Shared Web Bluetooth lifecycle: browser picker, GATT connect with timeout, drop detection and
 * listener fan-out. Reconnect policy and connection state stay in the domain.
 */
export function bleGateway(
	profile: BleProfile,
	{ clock, bluetooth = browserBluetooth, registry }: BleDeps
): BleGateway {
	// Browser device handles stay local to this gateway; the registry stores only metadata.
	const known = new Map<ID, BleDevice>();
	// Reconnecting the same object must not install a second disconnect handler.
	const watched = new WeakSet<BleDevice>();
	const samples = new Set<(sample: SensorSample) => void>();
	const drops = new Set<(reason: string) => void>();
	const notices = new Set<(message: string | null) => void>();
	const buttons = new Set<(press: ControllerPress) => void>();
	let device: BleDevice | null = null;
	let session: Session | null = null;
	let closing = false;
	/** Counts connects, so one that finishes late knows whether a newer one took the device. */
	let attempts = 0;
	/** Counts connects and disconnects by the rider, so a connect can tell that it is no longer wanted. */
	let wishes = 0;
	/** Timestamp once per notification so all listeners receive the same normalized sample. */
	const emit = (readings: Readings) => {
		const sample = sensorSample(clock.now(), readings);
		for (const listener of samples) listener(sample);
	};
	/** Fan out a session's notice, or null when the problem it reported is over. */
	const notice = (message: string | null) => {
		for (const listener of notices) listener(message);
	};
	/** Fan out one controller press to every listener. */
	const press = (value: ControllerPress) => {
		for (const listener of buttons) listener(value);
	};
	/** Project a browser handle into portable identity data for the board and saved-device list. */
	const info = (picked: BleDevice): DeviceInfo => ({
		id: picked.id as ID,
		name: picked.name || 'Unnamed device',
		kind: profile.kind,
		protocols: [profile.protocol]
	});
	/** Forward unexpected drops from the active session only, ignoring old or user-closed links. */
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
	/** Resolve a known or still-permitted ID without prompting; failed enumeration requires repicking. */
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
	/**
	 * Bound the wait for both GATT connection and profile setup. Disconnect an already open
	 * server on failure; the deadline resolves the wait but cannot abort the browser promise, so
	 * a link that comes up after it is dropped instead of feeding the app beside a newer one.
	 */
	async function open(picked: BleDevice): Promise<Result<Session>> {
		const gatt = picked.gatt;
		if (!gatt) return err('This device has no GATT server.');
		const attempt = ++attempts;
		let expired = false;
		/** Release the device again, unless a newer connect uses the same link by now. */
		const dropLate = () => {
			if (attempt === attempts && gatt.connected) gatt.disconnect();
			return err('Connecting timed out.');
		};
		const opened = new Promise<Result<Session>>((resolve) => {
			const cancel = clock.after(CONNECT_TIMEOUT_MS, () => {
				expired = true;
				resolve(err('Connecting timed out.'));
			});
			gatt
				.connect()
				.then((server) => (expired ? dropLate() : profile.open(server, emit, clock, notice, press)))
				.then((result) => {
					if (expired && result.ok) {
						result.value.close();
						dropLate();
					}
					resolve(result);
				})
				.catch((reason: unknown) => resolve(err(failure(reason))))
				.finally(cancel);
		});
		const result = await opened;
		if (!result.ok && gatt.connected) gatt.disconnect();
		return result;
	}
	/** Bind a mode to the current session at call time, checking support and limits before encoding. */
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
		profile,
		/** Accept a device the shared detector picked, so connect() can open it without a new picker. */
		adopt(picked) {
			known.set(picked.id as ID, picked);
		},
		/** Open the user-initiated chooser; unsupported browsers and cancellations reject iteration. */
		async *scan(filter?: ScanFilter) {
			const api = bluetooth();
			if (!api) throw new Error(UNSUPPORTED);
			// Filters are alternatives; each combines one advertised service with one name prefix.
			const picked = await api.requestDevice({
				filters: pickerFilters(profile, filter?.namePrefix),
				optionalServices: profile.optionalServices ?? []
			});
			known.set(picked.id as ID, picked);
			yield info(picked);
		},
		/** Android forgets its permissions on reload, so a remembered device may need a new pick. */
		permitted: async (deviceId) => !!(await find(deviceId)),
		/** Rebuild profile state for a permitted device, retaining gateway subscribers across retries. */
		async connect(deviceId) {
			if (!bluetooth()) return err(UNSUPPORTED);
			const picked = await find(deviceId);
			if (!picked) return err('Pick the device again; the browser has not granted access to it.');
			if (device && device !== picked) await this.disconnect();
			session?.close();
			session = null;
			closing = false;
			device = picked;
			const wish = ++wishes;
			watch(picked);
			const result = await open(picked);
			if (wish !== wishes) {
				// Disconnected, or another device chosen, while this link was still being made.
				if (result.ok) result.value.close();
				if (device !== picked && picked.gatt?.connected) picked.gatt.disconnect();
				return err('Disconnected while connecting.');
			}
			if (!result.ok) return result;
			session = result.value;
			return ok({
				device: info(picked),
				protocol: profile.protocol,
				capabilities: session.capabilities
			});
		},
		/** Suppress loss reporting before releasing subscriptions and closing the browser link. */
		async disconnect() {
			closing = true;
			wishes++;
			session?.close();
			session = null;
			if (device?.gatt?.connected) device.gatt.disconnect();
			device = null;
		},
		/** Subscribe to normalized packets until the session owner calls the returned disposer. */
		onSample(listener) {
			samples.add(listener);
			return () => samples.delete(listener);
		},
		/** Attach a link-loss observer without starting a retry loop in the transport layer. */
		onDisconnect(listener) {
			drops.add(listener);
			return () => drops.delete(listener);
		},
		/** Attach an observer for problems that leave the link up, such as a refused Start. */
		onNotice(listener) {
			notices.add(listener);
			return () => notices.delete(listener);
		},
		/** Listen for controller presses across reconnects until the disposer is called. */
		onButton(listener) {
			buttons.add(listener);
			return () => buttons.delete(listener);
		},
		/** Ask the connected controller to vibrate; an error when none is connected or it has no haptics. */
		async haptic(pattern) {
			if (!session) return err('No controller is connected.');
			if (!session.haptic) return err('This device cannot vibrate.');
			return session.haptic(pattern);
		},
		/** Dispatch a constant-power target in watts through the active profile. */
		setErgTarget: control('erg'),
		/** Send a percentage for conversion to the trainer's native resistance scale. */
		setResistance: control('resistance'),
		/** Set simulated road grade in percent, independent of treadmill incline. */
		setSlope: control('slope'),
		/** Pass an explicit km/h target to the treadmill's range-checked command. */
		setSpeedTarget: control('speed'),
		/** Pass a signed percent incline to the treadmill's range-checked command. */
		setIncline: control('incline'),
		/** Restrict negotiated features, or the preconnection profile, to a selected sport. */
		capabilitiesFor: (sport) =>
			capabilitiesFor(session?.capabilities ?? profile.capabilities, sport, registry),
		/** Prefer actual session support over the protocol's potential features. */
		getCapabilities: () => session?.capabilities ?? profile.capabilities
	};
}

/** Convert browser connection exceptions into text suitable for the connection status row. */
export const failure = (reason: unknown) =>
	reason instanceof Error ? reason.message || reason.name : 'The device could not be reached.';
