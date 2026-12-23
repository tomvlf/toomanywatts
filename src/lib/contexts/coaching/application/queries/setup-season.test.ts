// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import type { PlanWeek } from '../../domain/model';
import { previewWeek } from './preview-week';
import { setupSeason } from './setup-season';

const session = (date: string, minutes: number, intensity: 'easy' | 'hard' = 'easy') => ({
	id: date,
	date,
	status: 'planned' as const,
	phase: 'base' as const,
	sport: 'ride' as const,
	workoutId: 'w',
	minutes,
	intensity,
	estimatedTss: null,
	appliedRules: []
});
/** A week starting on the given Monday with these sessions. */
const week = (index: number, startDate: string, sessions: PlanWeek['sessions'], empty = 0) =>
	previewWeek(
		{
			id: `week-${index}`,
			startDate,
			endDate: new Date(Date.parse(startDate) + 6 * 86_400_000).toISOString().slice(0, 10),
			phase: 'base',
			targetMinutes: 300,
			scheduledMinutes: sessions.reduce((sum, item) => sum + item.minutes, 0),
			targetTss: null,
			scheduledTss: null,
			rampRate: 0,
			sessions,
			appliedRules: []
		},
		index,
		empty
	);

it('projects a week with each session on its weekday', () => {
	const projected = week(0, '2027-01-04', [
		session('2027-01-05', 60),
		session('2027-01-07', 45, 'hard'),
		session('2027-01-10', 150)
	]);
	expect(projected).toMatchObject({
		number: 1,
		days: 7,
		scheduledMinutes: 255,
		hardMinutes: 45,
		sessions: 3,
		hardSessions: 1
	});
	expect(projected.planned).toEqual([
		{ weekday: 2, minutes: 60, intensity: 'easy' },
		{ weekday: 4, minutes: 45, intensity: 'hard' },
		{ weekday: 0, minutes: 150, intensity: 'easy' }
	]);
});

it('describes the biggest week day by day, with one long day', () => {
	const season = setupSeason(
		[
			week(0, '2027-01-04', [session('2027-01-05', 60)]),
			week(1, '2027-01-11', [
				session('2027-01-12', 60),
				session('2027-01-14', 45, 'hard'),
				session('2027-01-16', 150, 'hard')
			]),
			week(2, '2027-01-18', [session('2027-01-19', 170)], 2)
		],
		{ weeklyMinutes: 540, longestMinutes: 240 }
	);
	expect(season.peak).toEqual({ week: 2, minutes: 255 });
	expect(season.days).toEqual([
		{ weekday: 2, kind: 'easy', minutes: 60 },
		{ weekday: 4, kind: 'hard', minutes: 45 },
		{ weekday: 6, kind: 'long', minutes: 150 }
	]);
	// The longest session may fall outside the biggest week.
	expect(season.longestMinutes).toBe(170);
	expect(season.required).toEqual({ weeklyMinutes: 540, longestMinutes: 240 });
	expect(season.emptyDays).toBe(2);
});

it('names no long day for a single session or one hardly longer than the next', () => {
	expect(setupSeason([week(0, '2027-01-04', [session('2027-01-05', 60)])]).days).toEqual([
		{ weekday: 2, kind: 'easy', minutes: 60 }
	]);
	expect(
		setupSeason([
			week(0, '2027-01-04', [session('2027-01-05', 60), session('2027-01-07', 66, 'hard')])
		]).days.map((day) => day.kind)
	).toEqual(['easy', 'hard']);
});

it('keeps an empty season empty instead of filling in zeros', () => {
	expect(setupSeason([week(0, '2027-01-04', [], 3)])).toMatchObject({
		peak: null,
		longestMinutes: null,
		required: null,
		days: [],
		emptyDays: 3
	});
});
