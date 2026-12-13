// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import { stepDuration, workoutLength } from './duration';

describe('stepDuration', () => {
	it('never shows a raw float', () => {
		expect(stepDuration(1 / 3)).toBe('20 s');
		expect(stepDuration(0.5)).toBe('30 s');
		expect(stepDuration(1)).toBe('1 min');
		expect(stepDuration(1.5)).toBe('1 min 30 s');
		expect(stepDuration(20.83333333333334)).toBe('20 min 50 s');
	});
	it('keeps impossible values as --', () => {
		expect(stepDuration(NaN)).toBe('--');
		expect(stepDuration(-1)).toBe('--');
	});
	it('shows zero as a measured zero', () => {
		expect(stepDuration(0)).toBe('0 s');
	});
});

describe('workoutLength', () => {
	it('rounds whole workouts to minutes', () => {
		expect(workoutLength(20.83333333333334)).toBe('21 min');
		expect(workoutLength(60)).toBe('60 min');
	});
	it('keeps seconds for very short workouts and -- for invalid ones', () => {
		expect(workoutLength(0.5)).toBe('30 s');
		expect(workoutLength(Infinity)).toBe('--');
	});
});
