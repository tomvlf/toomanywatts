// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import { calendarDayWeekday } from '$lib/shared-kernel/calendar-core';
import type { CapacityVector, GoalPlannedSession, GoalTemplate } from '../goal-model';
import type { GoalWorkoutReference } from '../goal-ports';
import { daysBetween } from './dates';
import { generateGoalPlan, type GoalPlanInput, type GoalPlanResult } from './goal-season-planner';
import { GOAL_TEMPLATES, GRAN_FONDO_TEMPLATE } from './goal-templates';

const GOAL_DAY = '2027-04-18'; // a Sunday
const NO_HISTORY: CapacityVector = {
	weeklyMinutes: null,
	longestSessionMinutes: null,
	intensityMinutes: null,
	loadByMethod: []
};

/** Every duration in both intensities, so each prescription finds a workout of its own length. */
const everyLength: readonly GoalWorkoutReference[] = ['ride', 'run', 'swim', 'row'].flatMap(
	(sport) =>
		(['easy', 'hard'] as const).flatMap((intensity) =>
			Array.from({ length: 78 }, (_, i) => ({
				id: `${sport}-${intensity}-${15 + i * 5}`,
				sport,
				minutes: 15 + i * 5,
				intensity,
				estimatedTss: null
			}))
		)
);

function plan(
	template: GoalTemplate,
	weekdays: readonly number[],
	startDay: string,
	overrides: Partial<GoalPlanInput> = {}
): GoalPlanResult {
	const result = generateGoalPlan({
		goal: { sport: template.sport },
		days: weekdays.map((weekday) => ({ weekday })),
		startDay,
		goalDay: GOAL_DAY,
		timeZone: 'Europe/Brussels',
		demonstrated: NO_HISTORY,
		required: template.required,
		workouts: everyLength,
		stages: template.stages,
		...overrides
	});
	if (!result.ok) throw new Error(result.error);
	return result.value;
}

const daysToGoal = (session: GoalPlannedSession) => daysBetween(session.date, GOAL_DAY);
const minutes = (sessions: readonly GoalPlannedSession[]) =>
	sessions.reduce((sum, session) => sum + session.minutes, 0);
const between = (result: GoalPlanResult, from: number, through: number) =>
	result.sessions.filter(
		(session) => daysToGoal(session) >= from && daysToGoal(session) <= through
	);

/** One start per weekday, so the last plan week is one to seven days long. */
const STARTS = Array.from({ length: 7 }, (_, i) => `2026-12-${21 + i}`);
const DAY_CHOICES: readonly (readonly number[])[] = [
	[2],
	[2, 4, 6],
	[2, 6],
	[6, 0],
	[0, 2, 4, 6],
	[1, 2, 3, 4, 5, 6],
	[0, 1, 2, 3, 4, 5, 6]
];

describe('goal plan taper', () => {
	it('keeps the reported gran fondo plan easy on the day before the goal', () => {
		// Seen 2026-12-23: hard rides of 199 minutes on Thursday 15 and Saturday 17 April.
		const result = plan(GRAN_FONDO_TEMPLATE, [2, 4, 6], '2026-12-23');
		const lastWeek = result.sessions.filter((session) => session.date >= '2027-04-14');
		expect(lastWeek.map((session) => [session.date, session.intensity])).toEqual([
			['2027-04-15', 'hard'],
			['2027-04-17', 'easy']
		]);
		expect(Math.max(...lastWeek.map((session) => session.minutes))).toBeLessThan(90);
		// Four of the week's seven days are left, each at 55% of a normal day.
		expect(result.weeklyTargets.at(-1)!.target.weeklyMinutes).toBe(143);
		expect(result.weeklyTargets.at(-1)!.appliedRules.map((rule) => rule.explanation)).toEqual([
			expect.stringContaining('counts for 55% of a day in the last normal week (456 min)')
		]);
		expect(lastWeek[0]!.appliedRules.map((rule) => rule.explanation)).toEqual([
			"Taper session on 2027-04-15: role 'intensity', 67 min, cut to 55% of its normal 122 min but never under 20; the taper's only hard session."
		]);
	});

	it('gives the taper’s long session to the marked day, keeping the goal eve short', () => {
		const marked = plan(GRAN_FONDO_TEMPLATE, [2, 4, 6], '2026-12-23', {
			days: [{ weekday: 2, longest: true }, { weekday: 4 }, { weekday: 6 }]
		});
		const longs = marked.sessions
			.filter((session) => daysToGoal(session) <= 14 && session.role === 'long')
			.map((session) => session.date);
		// Tuesday is the day the athlete marked; the taper's long sessions move to it.
		expect(longs.length).toBeGreaterThan(0);
		for (const date of longs) expect(calendarDayWeekday(date)).toBe(2);
		// Without the mark the taper's long session follows the week's first slot instead.
		const plain = plan(GRAN_FONDO_TEMPLATE, [2, 4, 6], '2026-12-23');
		const plainLongs = plain.sessions
			.filter((session) => daysToGoal(session) <= 14 && session.role === 'long')
			.map((session) => session.date);
		expect(plainLongs.length).toBeGreaterThan(0);
		for (const date of plainLongs) expect(calendarDayWeekday(date)).not.toBe(2);
		// The day before the goal stays a short, easy session with the mark too.
		const eve = marked.sessions.filter((session) => daysToGoal(session) === 1);
		expect(eve.map((session) => session.intensity)).toEqual(['easy']);
		expect(eve[0]!.minutes).toBeLessThan(90);
	});

	describe.each(GOAL_TEMPLATES.map((template) => [template.id, template] as const))(
		'%s',
		(_id, template) => {
			const plans = DAY_CHOICES.flatMap((weekdays) =>
				STARTS.map((start) => ({
					name: `days ${weekdays.join()} from ${start}`,
					result: plan(template, weekdays, start)
				}))
			);

			it('has no hard session in the last two days before the goal', () => {
				for (const { name, result } of plans)
					expect(
						between(result, 1, 2).filter((session) => session.intensity === 'hard'),
						name
					).toEqual([]);
			});

			it('has at most one hard session in the taper, never the day after another', () => {
				for (const { name, result } of plans) {
					const hard = result.sessions.filter((session) => session.intensity === 'hard');
					const inTaper = hard.filter((session) => daysToGoal(session) <= 7);
					expect(inTaper.length, name).toBeLessThanOrEqual(1);
					for (const session of inTaper)
						expect(
							hard.some((other) => daysBetween(other.date, session.date) === 1),
							name
						).toBe(false);
				}
			});

			it('ends on a short, easy session', () => {
				for (const { name, result } of plans) {
					const taper = between(result, 1, 7);
					const last = taper.at(-1)!;
					expect(last.intensity, name).toBe('easy');
					expect(last.minutes, name).toBe(Math.min(...taper.map((session) => session.minutes)));
				}
			});

			it('trains clearly less in the last seven days than in the last normal week', () => {
				for (const { name, result } of plans)
					expect(minutes(between(result, 1, 7)), name).toBeLessThan(
						minutes(between(result, 15, 21)) * 0.75
					);
			});
		}
	);
});
