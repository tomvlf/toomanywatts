// SPDX-License-Identifier: Apache-2.0
/**
 * @file What the app knows about trainers and sensors: their kinds, readings and controls. "ERG" means
 * that the trainer holds a set power, however fast the rider pedals.
 */

import type { ID, Result } from '$lib/shared-kernel/types';
import { ok, err } from '$lib/shared-kernel/types';
import type { Cadence, Power, Timestamp } from '$lib/shared-kernel/value-objects';
import {
	getSport,
	type IndoorControl,
	type SportId,
	type SportRegistry
} from '$lib/shared-kernel/sports';

/** Speed in km/h, branded so it cannot be mixed up with another number. */
export type Speed = number & { readonly unit: 'km/h' };
/** Heart rate in beats per minute, branded like Speed. */
export type HeartRate = number & { readonly unit: 'bpm' };
/** Gateway and board key; a protocol in the model need not be available in this browser. */
export type Protocol = 'simulator' | 'ftms' | 'ant-fec' | 'hrs' | 'cscs' | 'cps' | 'rscs' | 'obc';

/** Protocols the app no longer offers, with the next step for a device saved under one. */
const RETIRED_PROTOCOLS: Readonly<Record<string, string>> = {
	wcps: 'Wahoo KICKR (WCPS) is no longer supported. Connect it again as "Smart trainer, treadmill or rower (FTMS)": KICKR trainers from 2018 on speak FTMS after a firmware update.',
	'fec-ble':
		'Tacx over FE-C is no longer supported. Connect it again as "Smart trainer, treadmill or rower (FTMS)": many newer Tacx trainers speak FTMS, some after a firmware update.'
};

/** The plain next step for a saved device whose protocol was retired; null for a current one. */
export const retiredProtocolNotice = (protocol: string): string | null =>
	Object.hasOwn(RETIRED_PROTOCOLS, protocol) ? RETIRED_PROTOCOLS[protocol]! : null;
/**
 * What a device is to the rider: a smart trainer, a heart-rate strap, a speed/cadence sensor, a
 * power meter, a running footpod or a ride controller with buttons.
 */
export type DeviceKind = 'trainer' | 'hr' | 'csc' | 'cps' | 'footpod' | 'controller';
/**
 * One controller input worth acting on: a button that went down (value 1), or the 1-based gear
 * a Gear Set asks for. Releases and repeats of the same state are not presses.
 */
export type ControllerPress = Readonly<{ button: number; value: number }>;
/** The vibration a controller can play back, as OpenBikeControl names them. */
export type HapticPattern =
	'stop' | 'single' | 'double' | 'triple' | 'long' | 'success' | 'warning' | 'error';
/** A device as the browser picker reported it: its ID, name, kind and the protocols it speaks. */
export type DeviceInfo = Readonly<{
	/** The browser's own name for the device; it says nothing about the owner. */
	id: ID;
	/** The name the maker gave it. */
	name: string;
	/** What it is to the rider. */
	kind: DeviceKind;
	/** The languages it speaks. */
	protocols: readonly Protocol[];
}>;
/**
 * One notification at device-clock time (ms), not a merge with the previous sample.
 * Units are W, crank rpm or running steps/min, km/h and bpm; null denotes no measurement.
 */
export type SensorSample = Readonly<{
	/** The moment of the reading. */
	at: Timestamp;
	/** Watts. */
	power: Power | null;
	/** Turns of the pedals, or steps, per minute. */
	cadence: Cadence | null;
	/** Kilometres per hour. */
	speed: Speed | null;
	/** Heartbeats per minute. */
	hr: HeartRate | null;
}>;
/** Which readings a connection can deliver; false means the gateway never reports it. */
export type Telemetry = Readonly<{ power: boolean; cadence: boolean; speed: boolean; hr: boolean }>;
/**
 * How a trainer or treadmill can be steered; the sport descriptor decides which modes a ride
 * may use.
 */
export type ControlMode = IndoorControl;
/** Top-level flags permit commands; telemetry.speed alone never authorizes speed changes. */
export type DeviceCapabilities = Readonly<Record<ControlMode, boolean> & { telemetry: Telemetry }>;
/** ERG uses watts, speed uses km/h, and resistance, grade and incline use percentages. */
export type ControlTarget = Readonly<{ mode: ControlMode; value: number }>;
/** One live link: the device, the protocol it was opened with and what it can measure and do. */
export type Connection = Readonly<{
	/** The device itself. */
	device: DeviceInfo;
	/** The language used on this link. */
	protocol: Protocol;
	/** What it can measure and how it can be steered. */
	capabilities: DeviceCapabilities;
}>;
/** The status a connection row shows while a link opens, runs, retries after a drop or ends. */
export type ConnectionState = 'connecting' | 'connected' | 'reconnecting' | 'disconnected';
/**
 * A device remembered on this device after an explicit connection, with the protocol used and
 * when (Unix ms). `ReconnectSavedDevices` reopens the newest one per protocol.
 */
export type SavedDevice = DeviceInfo & Readonly<{ protocol: Protocol; lastConnectedAt: number }>;

/** A reading as it comes from a device: a number, or nothing. */
type Reading = number | null | undefined;
/** Keep finite readings, including measured stops; codecs handle protocol-specific sentinels. */
const measured = (value: Reading) =>
	typeof value === 'number' && Number.isFinite(value) ? value : null;

/** Builds a sample in which every absent or non-finite reading stays null, never zero. */
export const sensorSample = (
	at: number,
	values: Partial<Record<'power' | 'cadence' | 'speed' | 'hr', Reading>>
): SensorSample => ({
	at: at as Timestamp,
	power: measured(values.power) as Power | null,
	cadence: measured(values.cadence) as Cadence | null,
	speed: measured(values.speed) as Speed | null,
	hr: measured(values.hr) as HeartRate | null
});

/** No readings at all: the starting point that `capabilities` fills in per gateway. */
export const noTelemetry: Telemetry = { power: false, cadence: false, speed: false, hr: false };
/** Expand a gateway's partial feature report, treating unspecified capabilities as unsupported. */
export const capabilities = (
	control: Partial<Record<ControlMode, boolean>>,
	telemetry: Partial<Telemetry>
): DeviceCapabilities => ({
	erg: control.erg ?? false,
	resistance: control.resistance ?? false,
	slope: control.slope ?? false,
	speed: control.speed ?? false,
	incline: control.incline ?? false,
	telemetry: { ...noTelemetry, ...telemetry }
});

/** Intersect the machine's actual controls with those allowed by the selected sport. */
export function capabilitiesFor(
	device: DeviceCapabilities,
	sport: SportId,
	registry?: SportRegistry
): DeviceCapabilities {
	const descriptor = getSport(sport, registry);
	// An unknown sport grants neither telemetry nor controls.
	if (!descriptor.ok) return capabilities({}, {});
	const { indoorControl, outdoorSensors } = descriptor.value;
	const control: Partial<Record<ControlMode, boolean>> = {};
	for (const mode of indoorControl) control[mode] = device[mode];
	const { power, cadence, speed, hr } = device.telemetry;
	return capabilities(control, {
		power: power && outdoorSensors.includes('power'),
		cadence: cadence && outdoorSensors.includes('cadence'),
		// Speed readout is independent of both the outdoor sensor list and speed control.
		speed,
		hr: hr && outdoorSensors.includes('hr')
	});
}

/** Application limits; a treadmill must also accept the target on its own range and step. */
export const CONTROL_LIMITS: Readonly<Record<ControlMode, Readonly<{ min: number; max: number }>>> =
	{
		erg: { min: 0, max: 2000 },
		resistance: { min: 0, max: 100 },
		slope: { min: -40, max: 40 },
		speed: { min: 0, max: 40 },
		incline: { min: -40, max: 40 }
	};

/** Rejects instead of clamping, so a requested target is never silently changed. */
export function controlTarget(mode: ControlMode, value: number): Result<ControlTarget> {
	const { min, max } = CONTROL_LIMITS[mode];
	if (!Number.isFinite(value)) return err(`${label(mode)} needs a number.`);
	if (value < min || value > max) return err(`${label(mode)} must be between ${min} and ${max}.`);
	// FTMS encodes hundredths of km/h and tenths of a percent; only ERG rounds to whole watts.
	const resolution = mode === 'speed' ? 100 : mode === 'incline' ? 10 : null;
	if (resolution && Math.round(value * resolution) / resolution !== value)
		return err(`${label(mode)} requires increments of ${1 / resolution}.`);
	return ok({ mode, value: mode === 'erg' ? Math.round(value) : value });
}

/** Share rider-facing mode names between target validation and missing-trainer errors. */
export const label = (mode: ControlMode) =>
	({
		erg: 'ERG target',
		resistance: 'Resistance',
		slope: 'Slope',
		speed: 'Speed (km/h)',
		incline: 'Incline (%)'
	})[mode];
