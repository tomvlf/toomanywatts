// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import { bikeWeight } from './bike';

it('accepts 3 to 30 kg, rounded to 0.1 kg', () => {
	expect(bikeWeight(3)).toEqual({ ok: true, value: 3 });
	expect(bikeWeight(8.46)).toEqual({ ok: true, value: 8.5 });
	expect(bikeWeight(30)).toEqual({ ok: true, value: 30 });
});

it('refuses weights outside the range or not a number', () => {
	expect(bikeWeight(2.9).ok).toBe(false);
	expect(bikeWeight(30.1).ok).toBe(false);
	expect(bikeWeight(Number.NaN)).toEqual({
		ok: false,
		error: 'Enter the bike weight as a number of kilograms.'
	});
});
