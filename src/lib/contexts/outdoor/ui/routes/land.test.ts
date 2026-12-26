// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import { landOf } from './land';

const box = { width: 400, height: 300, top: 100, foot: 50, side: 20 };

it('puts the highest place under the words and the lowest on the ground', () => {
	const { x, y } = landOf([10, 510, 10], box);
	expect([x(0), x(1), x(2)]).toEqual([20, 200, 380]);
	expect([y(0), y(1), y(2)]).toEqual([250, 100, 250]);
});

it('keeps a flat road low instead of blowing its bumps up to mountains', () => {
	const { y } = landOf([5, 20], box);
	expect(y(0)).toBe(250);
	expect(y(1)).toBe(235);
});

it('draws only the ground between two places', () => {
	expect(landOf([0, 150, 0], box).area(1, 2)).toBe('M200 300L200 100L380 250L380 300Z');
});
