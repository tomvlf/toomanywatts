// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import { bigLength, hoursMinutes } from './length';

describe('lengths', () => {
	it('reads as minutes below an hour and as hours from there', () => {
		expect([20, 59, 60, 65, 150].map(hoursMinutes)).toEqual([
			'20 min',
			'59 min',
			'1 h',
			'1 h 05',
			'2 h 30'
		]);
	});

	it('sets the units of the large number apart, with a plus at the end of the slider', () => {
		const say = (minutes: number) =>
			bigLength(minutes).map(({ text, unit }) => (unit ? `(${text})` : text));
		expect(say(45)).toEqual(['45', '(min)']);
		expect(say(90)).toEqual(['1', '(h)', '30']);
		expect(say(180)).toEqual(['3', '(h)', '(+)']);
	});
});
