import type { ID, Result } from '$lib/shared-kernel/types';
import { ok, err } from '$lib/shared-kernel/types';
import type { Cadence, Power, Timestamp } from '$lib/shared-kernel/value-objects';

export type Speed = number & { readonly unit: 'km/h' };
export type HeartRate = number & { readonly unit: 'bpm' };
export type Protocol =
	'simulator' | 'ftms' | 'fec-ble' | 'wcps' | 'ant-fec' | 'hrs' | 'cscs' | 'cps';
export type DeviceKind = 'trainer' | 'hr' | 'csc' | 'cps';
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
export type DeviceCapabilities = Readonly<{
	erg: boolean;
	resistance: boolean;
	slope: boolean;
	telemetry: Telemetry;
}>;
export type ControlMode = 'erg' | 'resistance' | 'slope';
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
	telemetry: { ...noTelemetry, ...telemetry }
});

/** Protocol-independent bounds: ERG watts, resistance percent, slope grade percent (FTMS range). */
export const CONTROL_LIMITS: Readonly<Record<ControlMode, Readonly<{ min: number; max: number }>>> =
	{
		erg: { min: 0, max: 2000 },
		resistance: { min: 0, max: 100 },
		slope: { min: -40, max: 40 }
	};

/** Rejects instead of clamping, so a requested target is never silently changed. */
export function controlTarget(mode: ControlMode, value: number): Result<ControlTarget> {
	const { min, max } = CONTROL_LIMITS[mode];
	if (!Number.isFinite(value)) return err(`${label(mode)} needs a number.`);
	if (value < min || value > max) return err(`${label(mode)} must be between ${min} and ${max}.`);
	return ok({ mode, value: mode === 'erg' ? Math.round(value) : value });
}

export const label = (mode: ControlMode) =>
	({ erg: 'ERG target', resistance: 'Resistance', slope: 'Slope' })[mode];
