// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import fixtures from '../__fixtures__/ftms.json';
import { fromHex, hex } from './bytes';
import {
	decodeFeatures,
	decodeIndoorBikeData,
	decodePowerRange,
	decodeResponse,
	decodeRowerData,
	encodePower,
	encodeRequestControl,
	encodeResistance,
	encodeSimulation,
	encodeStart,
	type Simulation
} from './ftms';

const encoders: Record<string, (value?: unknown) => Uint8Array> = {
	requestControl: encodeRequestControl,
	start: encodeStart,
	power: (value) => encodePower(value as number),
	resistance: (value) => encodeResistance(value as number),
	simulation: (value) => encodeSimulation(value as Simulation)
};

describe('FTMS codec', () => {
	it.each(fixtures.indoorBikeData)('decodes $name', ({ hex: trace, expected }) => {
		const decoded = decodeIndoorBikeData(fromHex(trace));
		expect(decoded.ok && decoded.value).toMatchObject(expected);
	});
	it('reports a zero heart rate from a bike without a strap as unknown, not 0 bpm', () => {
		// Flags 0x0200: instantaneous speed present, heart rate present; speed 10 km/h, HR 0.
		const decoded = decodeIndoorBikeData(fromHex('00 02 e8 03 00'));
		expect(decoded.ok && decoded.value).toMatchObject({ speed: 10, hr: null });
		expect(decodeIndoorBikeData(fromHex('00 02 e8 03 8c'))).toMatchObject({
			ok: true,
			value: { hr: 140 }
		});
	});
	// The layouts follow the GATT Specification Supplement, section 3.213.
	it.each([
		{
			name: 'stroke rate, pace, power and heart rate',
			trace: '28 02 30 0a 00 78 00 b4 00 8c',
			more: false,
			readings: { cadence: 24, speed: 15, power: 180, hr: 140 }
		},
		{
			name: 'every field, skipping what the app does not use',
			trace:
				'fe 1f 31 0a 00 2e 10 27 00 78 00 7d 00 b4 00 aa 00 05 64 00 f4 01 08 8c 50 3c 00 58 02',
			more: false,
			readings: { cadence: 24.5, speed: 15, power: 180, hr: 140 }
		},
		{
			name: 'the first half of a moment, without a stroke rate',
			trace: '29 00 78 00 b4 00',
			more: true,
			readings: { speed: 15, power: 180 }
		},
		{
			name: 'no pace and no strap as unknown',
			trace: '08 02 00 0a 00 00 00 00',
			more: false,
			readings: { cadence: 0, speed: null, hr: null }
		}
	])('decodes rower data: $name', ({ trace, more, readings }) => {
		expect(decodeRowerData(fromHex(trace))).toEqual({ ok: true, value: { more, readings } });
	});
	it.each(['', '28', '28 02 30 0a', '28 02 30 0a 00 78 00 b4 00', '01 01 64 00 f4 01'])(
		'rejects truncated rower data "%s"',
		(trace) => {
			expect(decodeRowerData(trace ? fromHex(trace) : new Uint8Array()).ok).toBe(false);
		}
	);
	it.each(fixtures.truncated)(
		'rejects the truncated packet %s instead of shifting fields',
		(trace) => {
			expect(decodeIndoorBikeData(fromHex(trace)).ok).toBe(false);
		}
	);
	it.each(fixtures.commands)('encodes $name byte-exact', ({ encode, value, hex: trace }) => {
		expect(hex(encoders[encode](value))).toBe(trace);
	});
	it.each(fixtures.powerRange)('decodes power range $hex', ({ hex: trace, expected }) => {
		expect(decodePowerRange(fromHex(trace))).toEqual({ ok: true, value: expected });
		expect(decodePowerRange(fromHex('00 00')).ok).toBe(false);
	});
	it.each(fixtures.features)('decodes features: $name', ({ hex: trace, expected }) => {
		expect(decodeFeatures(fromHex(trace))).toEqual({
			ok: true,
			value: { ...expected, speedTarget: false, inclineTarget: false }
		});
		expect(decodeFeatures(fromHex('83 40')).ok).toBe(false);
	});
	it.each(fixtures.responses)('maps response $reply to $request', (row) => {
		const result = decodeResponse(fromHex(row.request), fromHex(row.reply));
		if (row.ignored) expect(result).toBeUndefined();
		else if (row.ok) expect(result).toEqual({ ok: true, value: undefined });
		else expect(result).toEqual({ ok: false, error: row.error });
	});
});
