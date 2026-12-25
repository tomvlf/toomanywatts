// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import { keyStep, stepAt } from './slider';

it('moves by keys and stays between the ends', () => {
	const from = (key: string) => keyStep(key, 5, 20);
	expect(['ArrowLeft', 'ArrowDown', 'ArrowRight', 'ArrowUp'].map(from)).toEqual([4, 4, 6, 6]);
	expect(['PageDown', 'PageUp', 'Home', 'End'].map(from)).toEqual([0, 15, 0, 20]);
	expect(keyStep('PageUp', 15, 20)).toBe(20);
	expect(from('Tab')).toBeNull();
});
it('finds the step under a pointer', () => {
	expect([-5, 0, 50, 100, 300].map((at) => stepAt(at, 100, 20))).toEqual([0, 0, 10, 20, 20]);
	expect(stepAt(10, 0, 20)).toBe(0);
});
