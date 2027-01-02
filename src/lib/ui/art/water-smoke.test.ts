// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import { ATHLETE } from './athlete.js';

describe('water drawings execute with app-shaped inputs', () => {
	it('draws the Athlete room of every sport around the labels that are there', () => {
		const place = { wide: false, high: 420, z: 420 / 440, cx: 195, y: (v: number) => 270 + v };
		for (const sport of ['ride', 'run', 'swim', 'row'] as const)
			for (const wide of [false, true]) {
				const w = wide ? 1000 : 390;
				const { back, front, you } = ATHLETE.room({
					w,
					h: 700,
					place: { ...place, wide, cx: w / 2 },
					sport,
					who: 'woman',
					kg: null,
					full: 0.5,
					labels: { main: { x: 20, y: 400, w: 120, h: 60 } }
				});
				expect(back + front).not.toMatch(/undefined|NaN/);
				// One dotted line for the one label.
				expect(front.match(/stroke-dasharray/g)).toHaveLength(1);
				expect(you.every(Number.isFinite)).toBe(true);
			}
	});
});
