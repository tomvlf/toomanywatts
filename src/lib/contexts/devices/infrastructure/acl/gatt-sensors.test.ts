// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import fixtures from '../__fixtures__/gatt-sensors.json';
import { fromHex } from './bytes';
import {
	decodeCsc,
	decodeCyclingPower,
	decodeHeartRate,
	kmh,
	revolutionRate,
	rpm
} from './gatt-sensors';

describe('GATT sensor codecs', () => {
	it.each(fixtures.heartRate)('decodes $name heart rate', ({ hex, expected }) => {
		expect(decodeHeartRate(fromHex(hex))).toEqual({ ok: true, value: expected });
	});
	it.each(fixtures.csc)('decodes CSC $name', ({ hex, expected }) => {
		expect(decodeCsc(fromHex(hex))).toEqual({ ok: true, value: expected });
	});
	it.each(fixtures.power)('decodes cycling power: $name', ({ hex, expected }) => {
		const decoded = decodeCyclingPower(fromHex(hex));
		expect(decoded.ok && decoded.value).toMatchObject(expected);
	});
	it('rejects truncated packets', () => {
		for (const hex of fixtures.heartRateTruncated)
			expect(decodeHeartRate(fromHex(hex)).ok).toBe(false);
		for (const hex of fixtures.cscTruncated) expect(decodeCsc(fromHex(hex)).ok).toBe(false);
		for (const hex of fixtures.powerTruncated)
			expect(decodeCyclingPower(fromHex(hex)).ok).toBe(false);
	});

	const replay = (rows: { at: number; hex: string }[], pick: 'wheel' | 'crank', ticks = 1024) => {
		const rate = revolutionRate({ revBits: pick === 'wheel' ? 32 : 16, ticksPerSecond: ticks });
		return rows.map(({ at, hex }) => {
			const decoded = decodeCsc(fromHex(hex));
			if (!decoded.ok || !decoded.value[pick]) throw new Error(hex);
			return rate(decoded.value[pick]!, at);
		});
	};
	it('derives cadence from crank deltas, holds it between events and reports a real stop', () => {
		expect(replay(fixtures.cadenceSequence, 'crank').map(rpm)).toEqual(
			fixtures.cadenceSequence.map((row) => row.cadence)
		);
	});
	it('handles counter and event-time wraparound', () => {
		expect(replay(fixtures.wrapSequence, 'crank').map(rpm)).toEqual([null, 60]);
	});
	it('derives speed from wheel deltas and the wheel circumference', () => {
		const [first, second] = replay(fixtures.speedSequence, 'wheel').map((rate) => kmh(rate));
		expect(first).toBeNull();
		expect(second).toBeCloseTo(fixtures.speedSequence[1].speed!, 6);
	});
});
