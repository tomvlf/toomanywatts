// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import type { CoachDecision } from '$lib/contexts/coaching/application/dto';
import { trainToday } from './train-today';

type Session = NonNullable<CoachDecision['session']>;
const decide = (session: Partial<Session> | null) =>
	({
		planId: 'plan',
		session: session && {
			id: 'session',
			workoutId: 'workout',
			minutes: 75,
			status: 'planned',
			...session
		}
	}) as CoachDecision;

describe('today on the Train sheet', () => {
	it('names the workout and its length, with the link the start screen checks', () => {
		expect(trainToday(decide({}), 'Sweet spot 2 × 20 min')).toEqual({
			line: 'Sweet spot 2 × 20 min, 1\u00a0h\u00a015',
			planId: 'plan',
			plannedSessionId: 'session',
			swimId: null
		});
		expect(trainToday(decide({}), null)?.line).toBe('1\u00a0h\u00a015');
	});

	it('opens a swim at the pool, because the app cannot record it', () => {
		expect(trainToday(decide({ sport: 'swim' }), '8 × 100 m')?.swimId).toBe('workout');
	});

	it('offers nothing without a plan, on a rest day, or when the coach holds the session', () => {
		expect(trainToday(null, null)).toBeNull();
		expect(trainToday(decide(null), null)).toBeNull();
		expect(trainToday(decide({ workoutId: '' }), null)).toBeNull();
		expect(trainToday(decide({ status: 'withheld' }), 'Hard')).toBeNull();
		expect(trainToday(decide({ status: 'completed' }), 'Done')).toBeNull();
	});
});
