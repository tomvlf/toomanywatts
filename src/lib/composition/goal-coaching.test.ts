// SPDX-License-Identifier: Apache-2.0
import { beforeEach, describe, expect, it } from 'vitest';
import {
	goalCoachingRegistrations,
	hasGoalCoachingMode,
	registerGoalCoaching,
	resetGoalCoachingForTests
} from './goal-coaching';

describe('goal-coaching composition seam', () => {
	beforeEach(() => {
		resetGoalCoachingForTests();
	});

	it('starts with no registrations', () => {
		expect(goalCoachingRegistrations()).toEqual([]);
		expect(hasGoalCoachingMode('legacy')).toBe(false);
		expect(hasGoalCoachingMode('goal-directed')).toBe(false);
	});

	it('registers a module and reports its modes', () => {
		registerGoalCoaching({
			name: 'goal-planner',
			modes: ['goal-directed']
		});
		expect(goalCoachingRegistrations()).toHaveLength(1);
		expect(hasGoalCoachingMode('goal-directed')).toBe(true);
		expect(hasGoalCoachingMode('legacy')).toBe(false);
	});

	it('rejects duplicate registration names', () => {
		registerGoalCoaching({ name: 'goal-planner', modes: ['goal-directed'] });
		expect(() =>
			registerGoalCoaching({ name: 'goal-planner', modes: ['goal-directed'] })
		).toThrow('already registered');
	});

	it('supports multiple modules', () => {
		registerGoalCoaching({ name: 'goal-planner', modes: ['goal-directed'] });
		registerGoalCoaching({ name: 'goal-warnings', modes: ['goal-directed'] });
		expect(goalCoachingRegistrations()).toHaveLength(2);
	});

	it('resets between tests', () => {
		registerGoalCoaching({ name: 'goal-planner', modes: ['goal-directed'] });
		resetGoalCoachingForTests();
		expect(goalCoachingRegistrations()).toEqual([]);
	});
});
