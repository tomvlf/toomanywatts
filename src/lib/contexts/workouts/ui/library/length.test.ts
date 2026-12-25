// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import { bigLength } from './length';

describe('lengths', () => {
	it('sets the units of the large number apart, with a plus at the end of the slider', () => {
		const say = (minutes: number) =>
			bigLength(minutes).map(({ text, unit }) => (unit ? `(${text})` : text));
		expect(say(45)).toEqual(['45', '(min)']);
		expect(say(90)).toEqual(['1', '(h)', '30']);
		expect(say(180)).toEqual(['3', '(h)', '(+)']);
	});
});
