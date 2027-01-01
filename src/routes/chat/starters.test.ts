// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import type { ActivityListItemDto } from '$lib/contexts/analysis/application/queries/activity-calendar';
import type { DoneActivity, Plan, PlannedSession } from '$lib/contexts/coaching/domain/model';
import {
	buildPlanCalendar,
	type PlanCalendarDto
} from '$lib/contexts/coaching/application/queries/plan-calendar';
import { chatStarters, chatThings } from './starters';

const TODAY = '2026-12-24';
const planned = (date: string): PlannedSession => ({
	id: date,
	date,
	status: 'planned',
	phase: 'base',
	workoutId: `w-${date}`,
	minutes: 75,
	intensity: 'hard',
	estimatedTss: 60,
	appliedRules: []
});
function calendar(sessions: PlannedSession[], goalDate = '2027-03-07'): PlanCalendarDto {
	const plan = {
		id: 'plan',
		goal: { id: 'goal', name: 'Gran fondo', date: goalDate, priority: 'A' },
		weeks: [{ startDate: '2026-12-21', endDate: '2026-12-27', phase: 'base', sessions }]
	} as unknown as Plan;
	return {
		planId: 'plan',
		revision: 1,
		goal: plan.goal,
		today: TODAY,
		firstDay: '2026-12-21',
		lastDay: '2026-12-27',
		weeks: buildPlanCalendar(plan, [] as DoneActivity[], '2026-12-21', '2026-12-31', TODAY)
	};
}
const ride = (id: string, day: string, simulated = false) =>
	({
		id,
		sport: 'ride',
		sportLabel: 'Ride',
		recordedAt: Date.parse(`${day}T10:00:00Z`),
		durationMinutes: 135,
		distanceM: null,
		simulated
	}) as unknown as ActivityListItemDto;

const texts = (dto: PlanCalendarDto | null, activities: ActivityListItemDto[]) =>
	chatStarters(dto, chatThings(dto, activities, TODAY)).map((starter) => starter.text);

describe('chatStarters', () => {
	it('asks about the next workout, the last ride and the goal', () => {
		expect(
			texts(calendar([planned('2026-12-22'), planned('2026-12-26')]), [ride('a', '2026-12-19')])
		).toEqual([
			'I can’t train Saturday',
			'My legs are tired',
			'How was Saturday’s ride?',
			'Will I be ready for Gran fondo?'
		]);
	});

	it('says today, yesterday and a date as people do', () => {
		expect(texts(calendar([planned(TODAY)]), [ride('a', '2026-12-23')]).slice(0, 3)).toEqual([
			'I can’t train today',
			'My legs are tired',
			'How was yesterday’s ride?'
		]);
		expect(texts(null, [ride('a', '2026-11-02')])[0]).toBe('How was my ride of 2 Nov?');
	});

	it('asks nothing about a plan, a goal or a ride that is not there', () => {
		expect(texts(null, [])).toEqual(['What do I eat on a long ride?', 'How often should I rest?']);
		expect(texts(calendar([], '2026-12-20'), []).join()).not.toContain('Gran fondo');
	});
});

describe('chatThings', () => {
	it('uses the swim icon and sport name for a swim', () => {
		const swim = { ...ride('s', '2026-12-23'), sport: 'swim', sportLabel: 'Swim' };
		const things = chatThings(null, [swim], TODAY);
		expect(things[0]).toMatchObject({ icon: 'swim', name: 'Yesterday’s swim' });
		expect(chatStarters(null, things).find((starter) => starter.thing)).toMatchObject({
			icon: 'swim'
		});
	});

	it('uses the oar for a row', () => {
		const row = { ...ride('o', '2026-12-23'), sport: 'row', sportLabel: 'Row' };
		const things = chatThings(null, [row], TODAY);
		expect(things[0]).toMatchObject({ icon: 'row', name: 'Yesterday’s row' });
		expect(chatStarters(null, things).find((starter) => starter.thing)).toMatchObject({
			icon: 'row'
		});
	});

	it('offers the last three real activities, the next workout and the plan', () => {
		const things = chatThings(
			calendar([planned('2026-12-26')]),
			[
				ride('sim', TODAY, true),
				ride('a', '2026-12-23'),
				ride('b', '2026-12-19'),
				ride('c', '2026-12-01'),
				ride('d', '2026-11-20')
			],
			TODAY
		);
		expect(things.map((thing) => [thing.ref.kind, thing.name, thing.line])).toEqual([
			['activity', 'Yesterday’s ride', '23 Dec, 2 h 15'],
			['activity', 'Saturday’s ride', '19 Dec, 2 h 15'],
			['activity', 'Ride of 1 Dec', '1 Dec, 2 h 15'],
			['workout', 'The workout of Saturday', 'Hard ride, 1 h 15'],
			['plan', 'Gran fondo', 'Your plan, 7 March']
		]);
	});
});
