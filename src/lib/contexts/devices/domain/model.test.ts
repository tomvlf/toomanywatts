// SPDX-License-Identifier: Apache-2.0
import { it, expect } from 'vitest';
import { controlTarget, retiredProtocolNotice, sensorSample } from './model';
it('keeps missing or broken readings null instead of zero', () => {
	expect(sensorSample(5, { power: 0, cadence: NaN, hr: undefined })).toEqual({
		at: 5,
		power: 0,
		cadence: null,
		speed: null,
		hr: null
	});
});
it('rejects out-of-range targets instead of clamping them', () => {
	expect(controlTarget('erg', 199.6)).toEqual({ ok: true, value: { mode: 'erg', value: 200 } });
	expect(controlTarget('erg', 2500).ok).toBe(false);
	expect(controlTarget('slope', -41)).toEqual({
		ok: false,
		error: 'Slope must be between -40 and 40.'
	});
	expect(controlTarget('resistance', NaN).ok).toBe(false);
});
it('rejects nonfinite or unrepresentable treadmill targets without rounding', () => {
	for (const speed of [-0.1, 41, Infinity, 6.101])
		expect(controlTarget('speed', speed).ok).toBe(false);
	for (const incline of [-41, NaN, 2.51]) expect(controlTarget('incline', incline).ok).toBe(false);
	expect(controlTarget('speed', 10.12).ok).toBe(true);
	expect(controlTarget('incline', -3.5).ok).toBe(true);
});

it('names the next step for a device saved under a retired protocol, and nothing for current ones', () => {
	expect(retiredProtocolNotice('wcps')).toMatch(/no longer supported.*FTMS/);
	expect(retiredProtocolNotice('fec-ble')).toMatch(/Tacx.*no longer supported.*FTMS/);
	expect(retiredProtocolNotice('ftms')).toBeNull();
	expect(retiredProtocolNotice('toString')).toBeNull();
});
