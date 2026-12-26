// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import { againFrom } from './again';

const outside = { id: 'a1', sport: 'ride', workout: null, course: null, measuredRoad: true };
const workout = { id: 'w1', name: 'Sweet spot 2 × 20 min' };
const course = { kind: 'climb' as const, id: 'c1' };

describe('againFrom', () => {
	it('repeats the workout first, for a run too', () => {
		expect(againFrom({ ...outside, workout })).toEqual({ workoutId: 'w1' });
		expect(againFrom({ ...outside, sport: 'run', workout })).toEqual({ workoutId: 'w1' });
	});

	it('repeats the road an indoor ride followed', () => {
		expect(againFrom({ ...outside, course, measuredRoad: false })).toEqual({ course });
	});

	it('rides the road of an outside ride, also when its workout is gone', () => {
		const road = { course: { kind: 'activity', id: 'a1' } };
		expect(againFrom(outside)).toEqual(road);
		expect(againFrom({ ...outside, workout: { id: 'w1', name: null } })).toEqual(road);
	});

	it('offers nothing without heights, and no road for a run', () => {
		expect(againFrom({ ...outside, measuredRoad: false })).toBeNull();
		expect(againFrom({ ...outside, sport: 'run' })).toBeNull();
	});
});
