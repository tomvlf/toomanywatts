import { it, expect } from 'vitest';
import { controlTarget, sensorSample } from './model';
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
