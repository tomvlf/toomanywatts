// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import fixtures from '../__fixtures__/fec.json';
import { fromHex, hex } from './bytes';
import {
	decodePage,
	encodeResistance,
	encodeTargetPower,
	encodeTrackResistance,
	unframe
} from './fec';

const encoders: Record<string, (value: number) => Uint8Array> = {
	power: encodeTargetPower,
	grade: encodeTrackResistance,
	resistance: encodeResistance
};

describe('FE-C over BLE codec', () => {
	it.each(fixtures.commands)('frames $name byte-exact', ({ encode, value, hex: trace }) => {
		expect(hex(encoders[encode](value))).toBe(trace);
	});
	it.each(fixtures.telemetry)('decodes $name', ({ hex: trace, expected }) => {
		const page = unframe(fromHex(trace));
		const readings = page?.ok ? decodePage(page.value) : undefined;
		for (const [key, value] of Object.entries(expected))
			if (value === null) expect(readings?.[key as keyof typeof readings]).toBeNull();
			else expect(readings?.[key as keyof typeof readings]).toBeCloseTo(value, 4);
	});
	it.each(fixtures.corrupt)('rejects the corrupt message %s', (trace) => {
		expect(unframe(fromHex(trace))?.ok).toBe(false);
	});
	it.each(fixtures.ignored)('ignores the non-telemetry message %s', (trace) => {
		const page = unframe(fromHex(trace));
		expect(page === undefined || (page.ok && decodePage(page.value) === undefined)).toBe(true);
	});
});
