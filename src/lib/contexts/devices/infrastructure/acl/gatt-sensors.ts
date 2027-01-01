// SPDX-License-Identifier: Apache-2.0
/**
 * @file Codecs for the Bluetooth SIG sensor profiles: Heart Rate (0x180D), Cycling
 * Speed and Cadence (0x1816), Cycling Power (0x1818) and Running Speed and Cadence
 * (0x1814). Wheel and crank counters are cumulative; rates are derived from the delta
 * between successive notifications. Field layouts and scaling come from the public
 * Bluetooth SIG characteristic specifications.
 */

import { ok, err, type Result } from '$lib/shared-kernel/types';
import { reader } from './bytes';

/** Service and measurement characteristic assigned numbers (Bluetooth SIG). */
export const GATT = {
	heartRate: { service: 0x180d, measurement: 0x2a37 },
	cadenceSpeed: { service: 0x1816, measurement: 0x2a5b },
	runningSpeedCadence: { service: 0x1814, measurement: 0x2a53 },
	cyclingPower: { service: 0x1818, measurement: 0x2a63 }
} as const;

/* --------------------------------------------------------------------------
 * Heart Rate Measurement (0x2A37, HRS 1.0 §3.1)
 * ------------------------------------------------------------------------ */

/**
 * Decode a Heart Rate Measurement. Flags bit 0 selects uint8 (clear) or uint16 (set)
 * for the bpm value. Energy-expended and R-R interval fields, when present, follow
 * but are not surfaced here.
 */
export function decodeHeartRate(data: Uint8Array): Result<number> {
	try {
		const read = reader(data);
		const flags = read.u8();
		const bpm = (flags & 0x01) !== 0 ? read.u16() : read.u8();
		return ok(bpm);
	} catch {
		return err('Truncated heart rate measurement.');
	}
}

/* --------------------------------------------------------------------------
 * Running Speed and Cadence (0x2A53, RSCS 1.0 §3.1)
 * ------------------------------------------------------------------------ */

/** Instantaneous speed (km/h) and cadence (steps/min, both feet) from a footpod. */
export function decodeRsc(data: Uint8Array): Result<{ speed: number; cadence: number }> {
	try {
		const read = reader(data);
		const flags = read.u8();
		// Instantaneous speed: uint16 in 1/256 m/s; convert to km/h.
		const speed = (read.u16() / 256) * 3.6;
		const cadence = read.u8();
		// Optional stride length (uint16 cm) and total distance (uint32 in 0.1 m) follow.
		if (flags & 0x01) read.skip(2);
		if (flags & 0x02) read.skip(4);
		return ok({ speed, cadence });
	} catch {
		return err('Truncated running speed and cadence measurement.');
	}
}

/* --------------------------------------------------------------------------
 * Cycling Speed and Cadence (0x2A5B, CSCS 1.0 §3.1)
 * Cycling Power Measurement (0x2A63, CPS 1.0 §3.1)
 * ------------------------------------------------------------------------ */

/** A cumulative counter and the sensor's own timestamp of the last event (1/1024 s). */
export type Revolutions = Readonly<{ revs: number; time: number }>;

/** Raw counters from one notification; null for a part the sensor did not include. */
export type CscMeasurement = Readonly<{ wheel: Revolutions | null; crank: Revolutions | null }>;

/**
 * Decode a CSC Measurement. Flags bit 0 announces wheel revolutions (uint32 count +
 * uint16 event time in 1/1024 s); bit 1 announces crank revolutions (uint16 + uint16).
 */
export function decodeCsc(data: Uint8Array): Result<CscMeasurement> {
	try {
		const read = reader(data);
		const flags = read.u8();
		const wheel = (flags & 0x01) !== 0 ? { revs: read.u32(), time: read.u16() } : null;
		const crank = (flags & 0x02) !== 0 ? { revs: read.u16(), time: read.u16() } : null;
		return ok({ wheel, crank });
	} catch {
		return err('Truncated speed and cadence measurement.');
	}
}

/** One Cycling Power notification: instantaneous watts plus optional wheel/crank counters. */
export type PowerMeasurement = CscMeasurement & Readonly<{ power: number }>;

/**
 * Decode a Cycling Power Measurement. Layout: uint16 flags, sint16 instantaneous
 * power, then optional fields in flag order — pedal power balance (uint8, bit 0),
 * accumulated torque (uint16, bit 2), wheel revolutions (uint32 + uint16, bit 4),
 * crank revolutions (uint16 + uint16, bit 5). Optional fields before the counters
 * shift their byte offsets, so each is consumed in sequence.
 */
export function decodeCyclingPower(data: Uint8Array): Result<PowerMeasurement> {
	try {
		const read = reader(data);
		const flags = read.u16();
		const power = read.s16();
		if (flags & 0x0001) read.skip(1); // pedal power balance
		if (flags & 0x0004) read.skip(2); // accumulated torque
		const wheel = (flags & 0x0010) !== 0 ? { revs: read.u32(), time: read.u16() } : null;
		const crank = (flags & 0x0020) !== 0 ? { revs: read.u16(), time: read.u16() } : null;
		return ok({ power, wheel, crank });
	} catch {
		return err('Truncated cycling power measurement.');
	}
}

/* --------------------------------------------------------------------------
 * Revolution rate derivation
 * ------------------------------------------------------------------------ */

/** No new revolution within this window counts as a measured stop (0), not missing data. */
export const STOPPED_AFTER_MS = 3000;

/**
 * Create a function that converts successive cumulative-counter readings into a rate
 * (revolutions per second). The first reading establishes a baseline and yields null —
 * a single counter value says nothing about speed. Counters wrap; the delta computation
 * assumes less than one full span elapses between observations. If no new revolution
 * arrives within STOPPED_AFTER_MS of the last usable event, the rate becomes 0 (a real
 * stop), while repeated identical packets leave the previous rate untouched. After a silence as
 * long as one round of the sensor's clock nobody knows how many rounds passed, so the next event
 * is a new baseline.
 */
export function revolutionRate({
	revBits,
	ticksPerSecond
}: {
	/** Counter width: 16 for crank, 32 for wheel. Determines the wrap modulus. */
	revBits: 16 | 32;
	/** Sensor time units per second (1024 for CSC/CPS event times). */
	ticksPerSecond: number;
}) {
	const revSpan = 2 ** revBits;
	const tickSpan = 0x10000;
	const roundMs = (tickSpan / ticksPerSecond) * 1000;
	let previous: (Revolutions & { arrivedAt: number }) | null = null;
	let currentRate: number | null = null;

	return (event: Revolutions, now: number): number | null => {
		if (previous === null) {
			previous = { ...event, arrivedAt: now };
			return null;
		}
		const revs = (event.revs - previous.revs + revSpan) % revSpan;
		const ticks = (event.time - previous.time + tickSpan) % tickSpan;
		if (revs === 0 || ticks === 0) {
			// No progress: report a stop only once the last real event has aged out.
			if (now - previous.arrivedAt >= STOPPED_AFTER_MS) currentRate = 0;
			return currentRate;
		}
		const silentMs = now - previous.arrivedAt;
		previous = { ...event, arrivedAt: now };
		if (silentMs >= roundMs) return (currentRate = null);
		currentRate = revs / (ticks / ticksPerSecond);
		return currentRate;
	};
}

/** Wheel circumference in metres for a common 700x25C road wheel; used for speed derivation. */
export const DEFAULT_WHEEL_CIRCUMFERENCE_M = 2.105;

/** Convert revolutions per second to rpm; null stays null (baseline not yet established). */
export const rpm = (perSecond: number | null) => (perSecond === null ? null : perSecond * 60);

/** Convert wheel revolutions per second to km/h given a circumference in metres. */
export const kmh = (perSecond: number | null, circumference = DEFAULT_WHEEL_CIRCUMFERENCE_M) =>
	perSecond === null ? null : perSecond * circumference * 3.6;
