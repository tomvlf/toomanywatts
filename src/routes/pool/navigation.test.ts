// SPDX-License-Identifier: Apache-2.0

import { describe, expect, it } from 'vitest';
import { plannedSessionDestination } from './navigation';

const plan = {
	id: 'plan-1',
	weeks: [
		{
			sessions: [
				{ id: 'swim', sport: 'swim', workoutId: 'library:swim' },
				{ id: 'ride', sport: 'ride', workoutId: 'library:ride' }
			]
		}
	]
};

describe('plannedSessionDestination', () => {
	it('opens swimming in the pool and other sports in the player', () => {
		expect(plannedSessionDestination(plan, 'plan-1', 'swim')).toEqual({
			kind: 'pool',
			workoutId: 'library:swim'
		});
		expect(plannedSessionDestination(plan, 'plan-1', 'ride')).toEqual({ kind: 'player' });
	});

	it('keeps the player as the safe fallback for stale or unknown links', () => {
		expect(plannedSessionDestination(plan, 'other', 'swim')).toEqual({ kind: 'player' });
		expect(plannedSessionDestination(plan, 'plan-1', 'gone')).toEqual({ kind: 'player' });
		expect(plannedSessionDestination(null, 'plan-1', 'swim')).toEqual({ kind: 'player' });
	});
});
