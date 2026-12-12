// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import fixtures from '../__fixtures__/wcps.json';
import { fromHex, hex } from './bytes';
import {
	decodeReply,
	encodeErg,
	encodeGrade,
	encodeResistance,
	encodeSimMode,
	encodeUnlock,
	encodeWheelCircumference
} from './wcps';

type Sim = Parameters<typeof encodeSimMode>[0];
const encoders: Record<string, (value?: unknown) => Uint8Array> = {
	unlock: encodeUnlock,
	erg: (value) => encodeErg(value as number),
	grade: (value) => encodeGrade(value as number),
	resistance: (value) => encodeResistance(value as number),
	sim: (value) => encodeSimMode(value as Sim),
	wheel: (value) => encodeWheelCircumference(value as number)
};

describe('Wahoo WCPS codec', () => {
	it.each(fixtures.commands)('encodes $name byte-exact', ({ encode, value, hex: trace }) => {
		expect(hex(encoders[encode](value))).toBe(trace);
	});
	it.each(fixtures.replies)('maps reply $reply to $request', (row) => {
		const result = decodeReply(fromHex(row.request), fromHex(row.reply));
		if (row.ignored) expect(result).toBeUndefined();
		else if (row.ok) expect(result).toEqual({ ok: true, value: undefined });
		else expect(result).toEqual({ ok: false, error: row.error });
	});
});
