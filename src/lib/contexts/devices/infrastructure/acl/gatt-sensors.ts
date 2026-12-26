// SPDX-License-Identifier: Apache-2.0
/**
 * @file The languages of heart rate straps, speed and cadence sensors, power meters and footpods. Bike
 * sensors do not send a speed: they send how often the wheel has turned so far, and this file works
 * out the speed from two of those counts.
 */

import { ok, err, type Result } from '$lib/shared-kernel/types';
import { reader } from './bytes';

/** Bluetooth SIG sensor services. */
export const GATT = {
	heartRate: { service: 0x180d, measurement: 0x2a37 },
	cadenceSpeed: { service: 0x1816, measurement: 0x2a5b },
	runningSpeedCadence: { service: 0x1814, measurement: 0x2a53 },
	cyclingPower: { service: 0x1818, measurement: 0x2a63 }
} as const;

/** RSC Measurement: speed in 1/256 m/s, cadence in steps/minute (both feet). */
export function decodeRsc(data: Uint8Array): Result<{ speed: number; cadence: number }> {
	try {
		const read = reader(data);
		const flags = read.u8();
		const speed = (read.u16() / 256) * 3.6;
		const cadence = read.u8();
		if (flags & 1) read.skip(2); // Stride length
		if (flags & 2) read.skip(4); // Total distance
		return ok({ speed, cadence });
	} catch {
		return err('Truncated running speed and cadence measurement.');
	}
}

/** Heart Rate Measurement: flag bit 0 selects a 16-bit value. */
export function decodeHeartRate(data: Uint8Array): Result<number> {
	try {
		const read = reader(data);
		return ok(read.u8() & 1 ? read.u16() : read.u8());
	} catch {
		return err('Truncated heart rate measurement.');
	}
}

/** Cumulative count and last event's 16-bit device tick, not the notification's arrival time. */
export type Revolutions = Readonly<{ revs: number; time: number }>;
/**
 * Raw wheel and crank counters from one CSC notification; null when the sensor did not send
 * that part. Rates come later from `revolutionRate`.
 */
export type CscMeasurement = Readonly<{ wheel: Revolutions | null; crank: Revolutions | null }>;
/** CSC Measurement: wheel uint32 + uint16 (1/1024 s), crank uint16 + uint16 (1/1024 s). */
export function decodeCsc(data: Uint8Array): Result<CscMeasurement> {
	try {
		const read = reader(data);
		const flags = read.u8();
		const wheel = flags & 1 ? { revs: read.u32(), time: read.u16() } : null;
		const crank = flags & 2 ? { revs: read.u16(), time: read.u16() } : null;
		return ok({ wheel, crank });
	} catch {
		return err('Truncated speed and cadence measurement.');
	}
}

/** One Cycling Power notification: watts plus the optional wheel and crank counters. */
export type PowerMeasurement = CscMeasurement & Readonly<{ power: number }>;
/** Cycling Power Measurement: signed watts, then optional fields; wheel time is 1/2048 s. */
export function decodeCyclingPower(data: Uint8Array): Result<PowerMeasurement> {
	try {
		const read = reader(data);
		const flags = read.u16();
		const power = read.s16();
		// Pedal balance and accumulated torque, if present, shift the counter offsets.
		if (flags & 0x01) read.skip(1);
		if (flags & 0x04) read.skip(2);
		const wheel = flags & 0x10 ? { revs: read.u32(), time: read.u16() } : null;
		const crank = flags & 0x20 ? { revs: read.u16(), time: read.u16() } : null;
		return ok({ power, wheel, crank });
	} catch {
		return err('Truncated cycling power measurement.');
	}
}

/** No new revolution for this long counts as a measured stop (0), not a missing reading. */
export const STOPPED_AFTER_MS = 3000;
/**
 * Turns cumulative revolution counters into revolutions per second. The first event only sets a
 * baseline (null, not zero); no new revolution for STOPPED_AFTER_MS is a measured stop (0).
 */
export function revolutionRate({
	revBits,
	ticksPerSecond
}: {
	/** How large the sensor's counter is: after the highest number it starts at 0 again. */
	revBits: 16 | 32;
	/** How finely the sensor counts time. */
	ticksPerSecond: number;
}) {
	const revSpan = 2 ** revBits;
	let last: (Revolutions & { at: number }) | null = null;
	let rate: number | null = null;
	/** Feed successive packets from one counter, using local arrival time only to detect a stop. */
	return (event: Revolutions, now: number): number | null => {
		if (!last) {
			last = { ...event, at: now };
			return null;
		}
		// Each counter wraps independently; assume less than one full span between observations.
		const revs = (event.revs - last.revs + revSpan) % revSpan;
		const seconds = ((event.time - last.time + 0x10000) % 0x10000) / ticksPerSecond;
		if (revs === 0 || seconds === 0) {
			// Repeated packets must not reset the age of the last usable event.
			if (now - last.at >= STOPPED_AFTER_MS) rate = 0;
			return rate;
		}
		last = { ...event, at: now };
		rate = revs / seconds;
		return rate;
	};
}
/** Wheel circumference for speed from wheel revolutions: 2.105 m, a common 700x25C road wheel. */
export const DEFAULT_WHEEL_CIRCUMFERENCE_M = 2.105;
/** Convert crank revolutions per second to rpm without treating the baseline as zero. */
export const rpm = (perSecond: number | null) => (perSecond === null ? null : perSecond * 60);
/** Convert wheel revolutions per second using circumference in metres, preserving missing rates. */
export const kmh = (perSecond: number | null, circumference = DEFAULT_WHEEL_CIRCUMFERENCE_M) =>
	perSecond === null ? null : perSecond * circumference * 3.6;
