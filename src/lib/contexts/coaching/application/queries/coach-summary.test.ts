// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import { coachSentence, daysUntil, formWord, goalCountdown } from './coach-summary';

it('names form in the usual TSB bands and never guesses unknown form', () => {
	expect([formWord(12), formWord(5), formWord(-10), formWord(-11), formWord(-31)]).toEqual([
		'fresh',
		'neutral',
		'neutral',
		'building fitness',
		'carrying heavy fatigue'
	]);
	expect(formWord(null)).toBeNull();
});

it('counts down to the goal in whole UTC days', () => {
	const goal = { id: 'g', name: 'Fondo', date: '2027-03-01', priority: 'A' } as const;
	expect(daysUntil('2027-03-01', '2027-02-26')).toBe(3);
	expect(goalCountdown(goal, '2027-02-26')).toBe('Fondo in 3 days');
	expect(goalCountdown(goal, '2027-02-28')).toBe('Fondo tomorrow');
	expect(goalCountdown(goal, '2027-03-01')).toBe('Fondo today');
	expect(goalCountdown(goal, '2027-03-03')).toBe('Fondo was 2 days ago');
});

it('says form and today in one sentence', () => {
	const session = {
		id: 's',
		date: '2026-12-16',
		status: 'planned',
		phase: 'base',
		workoutId: 'w',
		minutes: 60,
		intensity: 'easy',
		estimatedTss: 40,
		appliedRules: []
	} as const;
	expect(coachSentence(-3.4, session)).toBe(
		'Your form is neutral (TSB -3); today: 60 min easy session.'
	);
	expect(coachSentence(null, null)).toBe('Your form is unknown; today: no session planned.');
});
