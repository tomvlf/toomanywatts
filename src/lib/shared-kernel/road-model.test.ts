// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import { pedalPowerAt, speedFromPower } from './road-model';

it('inverts speedFromPower: the power for a speed gives that speed back', () => {
	for (const grade of [-1, 0, 4, 8]) {
		const watts = pedalPowerAt(25, grade, { massKg: 80 });
		expect(watts.ok).toBe(true);
		if (!watts.ok) continue;
		const speed = speedFromPower(watts.value, grade, { massKg: 80 });
		expect(speed.ok && speed.value).toBeCloseTo(25, 1);
	}
});

it('never asks for negative pedal power', () => {
	expect(pedalPowerAt(15, -12, { massKg: 80 })).toEqual({ ok: true, value: 0 });
});

it('refuses a missing mass or bad input', () => {
	expect(pedalPowerAt(25, 0, {})).toEqual({
		ok: false,
		error: 'Rider and bike weight are needed to simulate speed.'
	});
	expect(pedalPowerAt(-1, 0, { massKg: 80 }).ok).toBe(false);
	expect(pedalPowerAt(25, Number.NaN, { massKg: 80 }).ok).toBe(false);
});
