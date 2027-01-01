// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import { err, ok } from '$lib/shared-kernel/types';
import type { DoneActivity, Plan } from '../../domain/model';
import { buildPlanCalendar } from './plan-calendar';
import { ReadActivityWeek } from './activity-week';

const session = (id: string, date: string, recordingId?: string) => ({
	id,
	date,
	status: recordingId ? 'completed' : 'planned',
	phase: 'base',
	workoutId: `w-${id}`,
	minutes: 60,
	intensity: 'easy',
	estimatedTss: 40,
	appliedRules: [],
	...(recordingId && { completedBy: { recordingId } })
});
const plan = {
	id: 'plan-1',
	goal: { id: 'goal', name: 'Spring classic', date: '2026-12-20', priority: 'A' },
	weeks: [
		{
			id: 'week-1',
			startDate: '2026-12-14',
			endDate: '2026-12-20',
			phase: 'base',
			sessions: [session('a', '2026-12-15', 'ride-1'), session('b', '2026-12-18')]
		}
	]
} as unknown as Plan;
const ride = (id: string, day: string, simulated = false): DoneActivity => ({
	id,
	sport: 'ride',
	day,
	durationMinutes: 50,
	tss: 40,
	simulated,
	name: null
});

const at = (day: string) => Date.parse(`${day}T09:00:00Z`);
const dayOf = (time: number) => new Date(time).toISOString().slice(0, 10);
const reader = (saved: Plan | null, activities: DoneActivity[], today = '2026-12-16') =>
	ReadActivityWeek(
		async (from, to) =>
			ok({
				planId: saved?.id ?? null,
				revision: saved?.revision ?? null,
				goal: null,
				today,
				firstDay: null,
				lastDay: null,
				weeks: buildPlanCalendar(saved, activities, from, to, today)
			}),
		dayOf
	);

it('gives the week done of planned and the session the activity completed', async () => {
	const read = reader(plan, [ride('ride-1', '2026-12-15'), ride('sim', '2026-12-16', true)]);
	expect(await read('ride-1', at('2026-12-15'))).toEqual(
		ok({
			day: '2026-12-15',
			weekStart: '2026-12-14',
			today: '2026-12-16',
			time: '50 min of 2 h',
			planned: { workoutId: 'w-a', minutes: 60 }
		})
	);
});

it('gives an older week and leaves out what was never planned', async () => {
	const read = reader(null, [ride('ride-0', '2026-02-04')]);
	expect(await read('ride-0', at('2026-02-04'))).toEqual(
		ok({
			day: '2026-02-04',
			weekStart: '2026-02-02',
			today: '2026-12-16',
			time: '50 min',
			planned: null
		})
	);
});

it('passes on why the calendar could not be read', async () => {
	const read = ReadActivityWeek(async () => err('Cannot load the latest coaching plan: x'), dayOf);
	expect(await read('ride-1', at('2026-12-15'))).toEqual(
		err('Cannot load the latest coaching plan: x')
	);
});
