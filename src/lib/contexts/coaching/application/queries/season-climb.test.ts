// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import type { Phase, Plan } from '../../domain/model';
import { climbGrade, climbWeeks, seasonClimb } from './season-climb';

const week = (number: number, phase: Phase, minutes: number) => ({
	number,
	startDate: `2026-12-${String(number).padStart(2, '0')}`,
	endDate: `2026-12-${String(number).padStart(2, '0')}`,
	phase,
	minutes
});

describe('climbGrade', () => {
	it('colours a steady week and uses the planner’s 2.5% and 5% ramp ceilings as edges', () => {
		expect(climbGrade(0, false)).toBe(2);
		expect(climbGrade(-0.4, false)).toBe(2);
		expect(climbGrade(2.4, false)).toBe(3);
		expect(climbGrade(2.5, false)).toBe(4);
		expect(climbGrade(4.9, false)).toBe(4);
		expect(climbGrade(5, false)).toBe(5);
		expect(climbGrade(9.9, false)).toBe(5);
		expect(climbGrade(10, false)).toBe(6);
	});

	it('gives easier and unknown weeks the lowest grade', () => {
		expect(climbGrade(12, true)).toBe(1);
		expect(climbGrade(null, false)).toBe(1);
	});
});

describe('climbWeeks', () => {
	it('compares with the last full-load week, so a return from recovery is no spike', () => {
		const weeks = climbWeeks([
			week(1, 'base', 300),
			week(2, 'base', 315),
			week(3, 'recovery', 220),
			week(4, 'base', 330),
			week(5, 'taper', 200)
		]);
		expect(weeks.map((w) => w.rampPercent)).toEqual([null, 5, -30.2, 4.8, -39.4]);
		expect(weeks.map((w) => w.easier)).toEqual([false, false, true, false, true]);
		expect(weeks.map((w) => w.grade)).toEqual([1, 5, 1, 4, 1]);
	});

	it('treats a build week below the reference as easier and keeps the old reference', () => {
		const weeks = climbWeeks([week(1, 'build', 400), week(2, 'build', 360), week(3, 'build', 410)]);
		expect(weeks[1]).toMatchObject({ easier: true, rampPercent: -10 });
		expect(weeks[2]!.rampPercent).toBe(2.5);
	});

	it('has no ramp until a week schedules something', () => {
		const weeks = climbWeeks([week(1, 'base', 0), week(2, 'base', 60), week(3, 'base', 63)]);
		expect(weeks.map((w) => w.rampPercent)).toEqual([null, null, 5]);
	});
});

const plan = (weeks: [string, string, Phase, number][]): Plan =>
	({
		id: 'plan-1',
		goal: { id: 'goal', name: 'Spring fondo', date: '2027-01-10', priority: 'A' },
		startDate: weeks[0]![0],
		weeks: weeks.map(([startDate, endDate, phase, scheduledMinutes], index) => ({
			id: `week-${index + 1}`,
			startDate,
			endDate,
			phase,
			targetMinutes: scheduledMinutes,
			scheduledMinutes,
			sessions: [],
			appliedRules: []
		}))
	}) as unknown as Plan;

describe('seasonClimb', () => {
	const saved = plan([
		['2026-12-14', '2026-12-20', 'base', 300],
		['2026-12-21', '2026-12-27', 'build', 315],
		['2026-12-28', '2027-01-03', 'taper', 200],
		['2027-01-04', '2027-01-10', 'taper', 150]
	]);

	it('places today in its week and counts down to the goal', () => {
		const climb = seasonClimb(saved, '2026-12-23');
		expect(climb.current).toBe(1);
		expect(climb.daysToGoal).toBe(18);
		expect(climb.daysToStart).toBe(0);
		expect(climb.weeks.map((w) => w.number)).toEqual([1, 2, 3, 4]);
	});

	it('has no current week before the start or after the end', () => {
		expect(seasonClimb(saved, '2026-12-10')).toMatchObject({ current: null, daysToStart: 4 });
		expect(seasonClimb(saved, '2027-01-12')).toMatchObject({ current: null, daysToGoal: -2 });
	});
});
