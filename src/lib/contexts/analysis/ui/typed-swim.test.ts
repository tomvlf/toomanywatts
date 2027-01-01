// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import { parseMetres, parseSwimTime, swimTimeText, whenText } from './typed-swim';

describe('what is typed in the "Your swim" sheet', () => {
	it('reads whole metres with or without a separator for thousands', () => {
		expect(['1500', ' 1,500 ', '1.500', '1 500', '12.000'].map(parseMetres)).toEqual([
			1500, 1500, 1500, 1500, 12_000
		]);
		expect(['', '0', '1500.5', '1,5', '-200', 'far'].map(parseMetres)).toEqual(
			Array.from({ length: 6 }, () => null)
		);
	});

	it('reads hours and minutes, and a lone number as minutes', () => {
		expect(['0:45', '1:05', '1:02:30', '45', ' 90 '].map(parseSwimTime)).toEqual([
			2700, 3900, 3750, 2700, 5400
		]);
		expect(['', '0:00', '0:75', '25:00', '1:2:3:4', 'long'].map(parseSwimTime)).toEqual(
			Array.from({ length: 6 }, () => null)
		);
	});

	it('writes a time and a moment the way the fields show them', () => {
		expect([2700, 3299, 3600].map(swimTimeText)).toEqual(['0:45', '0:55', '1:00']);
		expect(whenText(new Date(2027, 0, 1, 9, 5).getTime())).toBe('2027-01-01T09:05');
	});
});
