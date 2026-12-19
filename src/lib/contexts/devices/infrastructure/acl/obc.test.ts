// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import fixtures from '../__fixtures__/obc.json';
import { fromHex, hex } from './bytes';
import { decodeButtons, encodeAppInfo, encodeHaptic } from './obc';

describe('OpenBikeControl codec', () => {
	it.each(fixtures.buttons)('decodes $name', ({ hex: trace, expected }) => {
		expect(decodeButtons(fromHex(trace))).toEqual({ ok: true, value: expected });
	});

	it('refuses empty, wrong-type and truncated messages', () => {
		for (const trace of fixtures.refused) expect(decodeButtons(fromHex(trace)).ok).toBe(false);
	});

	it('encodes the spec haptic example: double, 200 ms, medium intensity', () => {
		expect(hex(encodeHaptic('double', 200, 0x80))).toBe(fixtures.haptic.hex);
	});

	it('encodes the spec app info example', () => {
		const encoded = encodeAppInfo('zwift', '1.52.0', [0x01, 0x02, 0x10, 0x14]);
		expect(encoded.ok && hex(encoded.value)).toBe(fixtures.appInfo.hex);
	});

	it('refuses app info that cannot fit its length bytes', () => {
		expect(encodeAppInfo('', '1', []).ok).toBe(false);
		expect(encodeAppInfo('x'.repeat(256), '1', []).ok).toBe(false);
	});
});
