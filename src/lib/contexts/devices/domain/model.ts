import type { ID, Result } from '$lib/shared-kernel/types';
import { ok, err } from '$lib/shared-kernel/types';
import type { Cadence, Power, Timestamp } from '$lib/shared-kernel/value-objects';
import {
	getSport,
	type IndoorControl,
	type SportId,
	type SportRegistry
} from '$lib/shared-kernel/sports';

export type Speed = number & { readonly unit: 'km/h' };
export type HeartRate = number & { readonly unit: 'bpm' };
export type Protocol =
	'simulator' | 'ftms' | 'fec-ble' | 'wcps' | 'ant-fec' | 'hrs' | 'cscs' | 'cps' | 'rscs';
export type DeviceKind = 'trainer' | 'hr' | 'csc' | 'cps' | 'footpod';
export type DeviceInfo = Readonly<{
	id: ID;
	name: string;
	kind: DeviceKind;
	protocols: readonly Protocol[];
}>;
export type SensorSample = Readonly<{
	at: Timestamp;
	power: Power | null;
	cadence: Cadence | null;
	speed: Speed | null;
	hr: HeartRate | null;
}>;
export type Telemetry = Readonly<{ power: boolean; cadence: boolean; speed: boolean; hr: boolean }>;
export type ControlMode = IndoorControl;
export type DeviceCapabilities = Readonly<Record<ControlMode, boolean> & { telemetry: Telemetry }>;
export type ControlTarget = Readonly<{ mode: ControlMode; value: number }>;
export type Connection = Readonly<{
	device: DeviceInfo;
	protocol: Protocol;
	capabilities: DeviceCapabilities;
}>;
export type ConnectionState = 'connecting' | 'connected' | 'reconnecting' | 'disconnected';
export type SavedDevice = DeviceInfo & Readonly<{ protocol: Protocol; lastConnectedAt: number }>;

type Reading = number | null | undefined;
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

export const noTelemetry: Telemetry = { power: false, cadence: false, speed: false, hr: false };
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
	if (!descriptor.ok) return capabilities({}, {});
	const { indoorControl, outdoorSensors } = descriptor.value;
	const control: Partial<Record<ControlMode, boolean>> = {};
	for (const mode of indoorControl) control[mode] = device[mode];
	const { power, cadence, speed, hr } = device.telemetry;
	return capabilities(control, {
		power: power && outdoorSensors.includes('power'),
		cadence: cadence && outdoorSensors.includes('cadence'),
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
	const resolution = mode === 'speed' ? 100 : mode === 'incline' ? 10 : null;
	if (resolution && Math.round(value * resolution) / resolution !== value)
		return err(`${label(mode)} requires increments of ${1 / resolution}.`);
	return ok({ mode, value: mode === 'erg' ? Math.round(value) : value });
}

export const label = (mode: ControlMode) =>
	({
		erg: 'ERG target',
		resistance: 'Resistance',
		slope: 'Slope',
		speed: 'Speed (km/h)',
		incline: 'Incline (%)'
	})[mode];
