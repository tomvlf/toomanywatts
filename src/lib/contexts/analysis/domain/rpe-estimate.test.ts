// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import { guessSessionRpe } from './rpe-estimate';

it('maps the intensity factor onto CR-10 after Coggan', () => {
	// One hour: TSS = 100 x IF^2.
	const at = (intensity: number) => guessSessionRpe(100 * intensity ** 2, 60, null);
	expect([0.5, 0.7, 0.85, 1, 1.1, 1.3].map(at)).toEqual([1, 3, 4, 6, 8, 9]);
	// Two hours at IF 0.7: 98 TSS.
	expect(guessSessionRpe(98, 120, 0)).toBe(3);
});

it('makes ten minutes above 105% of threshold at least very hard', () => {
	expect(guessSessionRpe(49, 60, 10)).toBe(7);
	expect(guessSessionRpe(49, 60, 9.5)).toBe(3);
	expect(guessSessionRpe(169, 60, 12)).toBe(9);
});

it('guesses nothing without load or duration', () => {
	expect(guessSessionRpe(null, 60, 20)).toBeNull();
	expect(guessSessionRpe(0, 60, null)).toBeNull();
	expect(guessSessionRpe(50, null, null)).toBeNull();
	expect(guessSessionRpe(50, 0, null)).toBeNull();
	expect(guessSessionRpe(Number.NaN, 60, null)).toBeNull();
	expect(guessSessionRpe(50, Number.POSITIVE_INFINITY, null)).toBeNull();
});
