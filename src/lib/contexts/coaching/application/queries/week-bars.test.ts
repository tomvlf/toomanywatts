// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import type { DoneActivity, Plan, PlannedSession } from '../../domain/model';
import { advisorCalendar } from './advisor-calendar';
import { buildPlanCalendar } from './plan-calendar';
import type { RevisedSession } from './revision-preview';
import { changeWords, longestDay, weekBars } from './week-bars';

const TODAY = '2026-12-24';
const session = (id: string, date: string, over: Partial<PlannedSession> = {}): PlannedSession => ({
	id,
	date,
	status: 'planned',
	phase: 'base',
	workoutId: `w-${id}`,
	minutes: 60,
	intensity: 'easy',
	estimatedTss: 40,
	appliedRules: [],
	...over
});
const activity = (id: string, day: string, over: Partial<DoneActivity> = {}): DoneActivity => ({
	id,
	sport: 'ride',
	day,
	durationMinutes: 50,
	tss: 40,
	simulated: false,
	name: 'Morning ride in a place',
	...over
});
const calendarOf = (sessions: PlannedSession[], done: DoneActivity[] = []) =>
	buildPlanCalendar(
		{
			id: 'plan',
			goal: { id: 'goal', name: 'Fondo', date: '2026-12-27', priority: 'A' },
			weeks: [{ startDate: '2026-12-21', endDate: '2026-12-27', phase: 'base', sessions }]
		} as unknown as Plan,
		done,
		'2026-12-21',
		'2026-12-27',
		TODAY
	)[0]!;

describe('weekBars', () => {
	it('draws what was done and what is still to come, and no past day without a ride', () => {
		const { days, minutes } = weekBars(
			calendarOf(
				[
					session('mon', '2026-12-21', {
						status: 'completed',
						intensity: 'hard',
						completedBy: { recordingId: 'a', match: 'linked' }
					}),
					session('tue', '2026-12-22'),
					session('fri', '2026-12-25', { minutes: 90 })
				],
				[
					activity('a', '2026-12-21'),
					activity('extra', '2026-12-23', { durationMinutes: null }),
					activity('sim', '2026-12-23', { simulated: true })
				]
			),
			TODAY
		);
		expect(days.map((day) => day.bars.map((bar) => [bar.kind, bar.minutes, bar.done]))).toEqual([
			[['hard', 50, true]],
			[],
			[['other', null, true]],
			[],
			[['long', 90, false]],
			[],
			[]
		]);
		// Unmeasured is unknown, not zero.
		expect(days[2]!.minutes).toBeNull();
		expect(minutes).toBe(140);
		expect(days[3]!.today).toBe(true);
		expect(days[6]!.goal).toBe(true);
	});

	it('outlines the day a workout would leave, also when it is skipped', () => {
		const now = calendarOf([
			session('fri', '2026-12-25'),
			session('sat', '2026-12-26', { minutes: 150 })
		]);
		const then = calendarOf([
			session('fri', '2026-12-25', { status: 'missed' }),
			session('sat', '2026-12-27', { minutes: 150 })
		]);
		const bars = weekBars(then, TODAY, now);
		expect(bars.days.map((day) => day.left)).toEqual([null, null, null, null, 60, 150, null]);
		expect(bars.minutes).toBe(150);
		expect(longestDay([bars])).toBe(150);
		expect(longestDay([])).toBe(1);
	});
});

describe('changeWords', () => {
	const label = (sport: string) => (sport === 'run' ? 'Run' : 'Ride');
	const at = (item: PlannedSession) => {
		// A longer ride in the same week, or every lone workout would be the long one.
		const days = calendarOf([session('long', '2026-12-27', { minutes: 200 }), item]).days;
		const day = days.find((one) => one.sessions.some(({ id }) => id === item.id))!;
		return { date: day.date, session: day.sessions.find(({ id }) => id === item.id)! };
	};
	const revised = (from: PlannedSession, to: PlannedSession): RevisedSession => ({
		id: from.id,
		from: at(from),
		to: at(to)
	});
	const fri = session('fri', '2026-12-25', { intensity: 'hard' });

	it('says a move, a swap and a skip in the words of the app', () => {
		const run = session('sat', '2026-12-26', { sport: 'run' });
		expect(
			changeWords(
				[
					revised(fri, { ...fri, date: '2026-12-26' }),
					revised(run, { ...run, date: '2026-12-25' })
				],
				TODAY,
				label
			)
		).toBe('Hard ride on Saturday, easy run on Friday');
		expect(
			changeWords(
				[revised(fri, { ...fri, workoutId: 'x', intensity: 'easy', minutes: 45 })],
				TODAY,
				label
			)
		).toBe('Easy ride of 45 min instead of hard ride on Friday');
		expect(changeWords([revised(fri, { ...fri, workoutId: 'x', minutes: 75 })], TODAY, label)).toBe(
			'Another hard ride of 1 h 15 on Friday'
		);
		const skip = {
			...fri,
			status: 'missed' as const,
			appliedRules: [{ id: 'athlete-skip', explanation: '' }]
		};
		expect(changeWords([revised(fri, skip)], TODAY, label)).toBe('No hard ride on Friday');
	});
});

describe('advisorCalendar', () => {
	it('gives the model weekdays, IDs and numbers, and no titles or empty days', () => {
		const week = calendarOf(
			[session('fri', '2026-12-25')],
			[activity('a', '2026-12-21'), activity('sim', '2026-12-22', { simulated: true })]
		);
		const read = advisorCalendar({
			planId: 'plan',
			revision: 4,
			goal: null,
			today: TODAY,
			firstDay: '2026-12-21',
			lastDay: '2026-12-27',
			weeks: [week]
		});
		expect(read).toMatchObject({ todayIs: 'Thursday', plan: { planId: 'plan', revision: 4 } });
		expect(read.weeks[0]!.days.map((day) => [day.weekday, day.date])).toEqual([
			['Monday', '2026-12-21'],
			['Friday', '2026-12-25']
		]);
		expect(JSON.stringify(read)).not.toContain('Morning ride');
	});
});
