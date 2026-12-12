// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import fixtures from '../__fixtures__/running.json';
import { fromHex, hex } from './bytes';
import {
	decodeFeatures,
	decodeInclineRange,
	decodeSpeedRange,
	decodeTreadmillData,
	encodeIncline,
	encodeSpeed
} from './ftms';
import { decodeRsc } from './gatt-sensors';

it.each(fixtures.treadmill)('reads treadmill flags: $name', ({ hex, expected }) => {
	const data = fromHex(hex);
	expect(decodeTreadmillData(data)).toEqual({ ok: true, value: expected });
	expect(decodeTreadmillData(data.slice(0, -2)).ok).toBe(false);
});

it.each(fixtures.footpod)('reads RSC speed and cadence: $hex', ({ hex, expected }) => {
	const data = fromHex(hex);
	expect(decodeRsc(data)).toEqual({ ok: true, value: expected });
	expect(decodeRsc(data.slice(0, -1)).ok).toBe(false);
});

it('decodes FTMS target feature bits and range units and encodes treadmill commands', () => {
	expect(decodeFeatures(fromHex(fixtures.features))).toMatchObject({
		ok: true,
		value: { speedTarget: true, inclineTarget: true, powerTarget: false, hr: true }
	});
	expect(decodeSpeedRange(fromHex(fixtures.speedRange))).toEqual({
		ok: true,
		value: { min: 0.5, max: 20, inc: 0.1 }
	});
	expect(decodeInclineRange(fromHex(fixtures.inclineRange))).toEqual({
		ok: true,
		value: { min: -3, max: 15, inc: 0.5 }
	});
	expect(decodeSpeedRange(fromHex('00 00')).ok).toBe(false);
	expect(decodeInclineRange(fromHex('00 00 96 00 00 00')).ok).toBe(false);
	expect(hex(encodeSpeed(6.1))).toBe(fixtures.speedTarget);
	expect(hex(encodeIncline(-2.5))).toBe(fixtures.inclineTarget);
});
