// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import { fixedClock } from '$lib/shared-kernel/types';
import { MemoryPlanRepository, memoryDoneActivityReader } from '../../domain/memory';
import type { DoneActivity, Plan, PlannedSession } from '../../domain/model';
import { GetPlanCalendar, isoWeek, mondayOf } from './plan-calendar';

const session = (id: string, date: string, status: PlannedSession['status'], tss: number | null) =>
	({
		id,
		date,
		status,
		phase: 'base',
		workoutId: `w-${id}`,
		minutes: 60,
		intensity: 'easy',
		estimatedTss: tss,
		appliedRules: []
	}) as const;

const plan = (sessions: PlannedSession[]): Plan =>
	({
		id: 'plan-1',
		goal: { id: 'goal', name: 'Spring classic', date: '2026-12-20', priority: 'A' },
		startDate: '2026-12-14',
		generatedAt: 1,
		revision: 1,
		phase: 'base',
		periodization: 'linear',
		volumeTier: 'low',
		availability: [],
		polarizationTargets: null,
		evidence: {
			asOf: null,
			sufficiency: 'missing',
			ftpWatts: null,
			recentWeeklyMinutes: null,
			recentWeeklyTss: null,
			longestSessionMinutes: null
		},
		confidence: 'low',
		weeks: [
			{
				id: 'week-1',
				startDate: '2026-12-14',
				endDate: '2026-12-20',
				phase: 'base',
				targetMinutes: 180,
				scheduledMinutes: 180,
				targetTss: null,
				scheduledTss: null,
				rampRate: 0,
				sessions,
				appliedRules: []
			}
		],
		workoutIds: [],
		appliedRules: []
	}) as Plan;

const activity = (id: string, day: string, extra: Partial<DoneActivity> = {}): DoneActivity => ({
	id,
	sport: 'ride',
	day,
	durationMinutes: 50,
	tss: 40,
	simulated: false,
	name: null,
	...extra
});

async function repoWith(saved: Plan | null) {
	const repo = new MemoryPlanRepository();
	if (saved)
		await repo.saveGenerated(saved, {
			id: 'audit',
			planId: saved.id,
			at: 1,
			kind: 'plan-generated',
			explanation: 'Plan generated.',
			confidence: 'low',
			appliedRules: []
		});
	return repo;
}

const clock = fixedClock(Date.parse('2026-12-16T09:00:00Z'));

it('starts weeks on Monday', () => {
	expect(mondayOf('2026-12-16')).toBe('2026-12-14');
	expect(mondayOf('2026-12-14')).toBe('2026-12-14');
	expect(mondayOf('2026-12-20')).toBe('2026-12-14');
});

it('numbers weeks the ISO way, across year ends', () => {
	expect(isoWeek('2026-12-16')).toBe(51);
	expect(isoWeek('2026-01-01')).toBe(1);
	expect(isoWeek('2027-01-01')).toBe(53);
	expect(isoWeek('2027-01-04')).toBe(1);
	expect(isoWeek('2024-12-30')).toBe(1);
});

it('lays planned sessions, done activities and the goal on their days with week totals', async () => {
	const repo = await repoWith(
		plan([
			session('mon', '2026-12-14', 'completed', 50),
			session('wed', '2026-12-16', 'planned', null),
			session('tue', '2026-12-15', 'missed', 70)
		])
	);
	const reader = memoryDoneActivityReader([
		activity('a1', '2026-12-14'),
		activity('a2', '2026-12-16', { tss: null }),
		activity('sim', '2026-12-17', { simulated: true }),
		activity('later', '2026-12-22')
	]);
	const result = await GetPlanCalendar(repo, reader, clock)('2026-12-16', '2026-12-16');
	expect(result.ok).toBe(true);
	if (!result.ok) return;
	const { weeks, today, goal, planId, firstDay, lastDay } = result.value;
	expect([planId, today, goal?.name]).toEqual(['plan-1', '2026-12-16', 'Spring classic']);
	expect([firstDay, lastDay]).toEqual(['2026-12-14', '2026-12-20']);
	expect(weeks).toHaveLength(1);
	const [week] = weeks;
	expect([week.start, week.end]).toEqual(['2026-12-14', '2026-12-20']);
	expect(week.days.map((day) => day.sessions.map((s) => s.id).join())).toEqual([
		'mon',
		'tue',
		'wed',
		'',
		'',
		'',
		''
	]);
	expect(week.days[2].today).toBe(true);
	expect(week.days[6].goal?.id).toBe('goal');
	expect(week.days[3].activities.map((a) => a.id)).toEqual(['sim']);
	expect(week.planned).toEqual({
		count: 3,
		minutes: 180,
		minutesMissing: 0,
		tss: 120,
		tssMissing: 1
	});
	// The simulated ride is listed but not counted; the unmeasured load is reported, not zeroed.
	expect(week.done).toEqual({ count: 2, minutes: 100, minutesMissing: 0, tss: 40, tssMissing: 1 });
	expect([week.completed, week.missed, week.withheld]).toEqual([1, 1, 0]);
	expect(week.week).toBe(51);
	// Each day carries its own planned and done totals for the day headers.
	expect(week.days[2].planned).toEqual({
		count: 1,
		minutes: 60,
		minutesMissing: 0,
		tss: null,
		tssMissing: 1
	});
	expect(week.days[2].done).toEqual({
		count: 1,
		minutes: 50,
		minutesMissing: 0,
		tss: null,
		tssMissing: 1
	});
	expect(week.days[3].done.count).toBe(0);
	expect(week.days[4].planned).toEqual({
		count: 0,
		minutes: null,
		minutesMissing: 0,
		tss: null,
		tssMissing: 0
	});
});

it('marks only sessions the coach paired by day as undoable', async () => {
	const repo = await repoWith(
		plan([
			{
				...session('auto', '2026-12-14', 'completed', 50),
				completedBy: { recordingId: 'r1', match: 'same-day' }
			},
			{
				...session('ride', '2026-12-15', 'completed', 50),
				completedBy: { recordingId: 'r2', match: 'linked' }
			},
			session('open', '2026-12-16', 'planned', 50)
		])
	);
	const result = await GetPlanCalendar(
		repo,
		memoryDoneActivityReader([]),
		clock
	)('2026-12-14', '2026-12-16');
	expect(
		result.ok &&
			result.value.weeks[0].days.flatMap((day) => day.sessions.map((s) => [s.id, s.autoMatched]))
	).toEqual([
		['auto', true],
		['ride', false],
		['open', false]
	]);
});

it('shows activities without a plan and keeps unmeasured weeks null', async () => {
	const result = await GetPlanCalendar(
		await repoWith(null),
		memoryDoneActivityReader([activity('a', '2026-12-08', { durationMinutes: null, tss: null })]),
		clock
	)('2026-12-01', '2026-12-16');
	expect(result.ok && result.value.planId).toBeNull();
	expect(result.ok && [result.value.firstDay, result.value.lastDay]).toEqual([null, null]);
	expect(result.ok && result.value.weeks.map((w) => w.start)).toEqual([
		'2026-11-30',
		'2026-12-07',
		'2026-12-14'
	]);
	expect(result.ok && result.value.weeks[1].done).toEqual({
		count: 1,
		minutes: null,
		minutesMissing: 1,
		tss: null,
		tssMissing: 1
	});
});

it('reports bad ranges and unreadable activities instead of an empty calendar', async () => {
	const repo = await repoWith(null);
	const query = GetPlanCalendar(repo, memoryDoneActivityReader([]), clock);
	expect((await query('2026-12-16', '2026-12-01')).ok).toBe(false);
	expect((await query('2026-13-01', '2026-12-01')).ok).toBe(false);
	expect((await query('2025-01-01', '2026-12-31')).ok).toBe(false);
	const broken = await GetPlanCalendar(
		repo,
		memoryDoneActivityReader({ error: 'disk' }),
		clock
	)('2026-12-14', '2026-12-20');
	expect(broken).toEqual({ ok: false, error: 'Cannot read your saved activities: disk' });
});

it('uses the plan’s own day, and still shows activities when its time zone is unreadable', async () => {
	const late = fixedClock(Date.parse('2026-12-16T23:30:00Z'));
	const today = async (timeZone: string) => {
		const local: Plan = { ...plan([]), dateFrame: 'local', timeZone };
		const query = GetPlanCalendar(await repoWith(local), memoryDoneActivityReader([]), late);
		const result = await query('2026-12-14', '2026-12-20');
		return result.ok && result.value.today;
	};
	expect(await today('Europe/Brussels')).toBe('2026-12-17');
	expect(await today('Nowhere/None')).toBe('2026-12-16');
});
