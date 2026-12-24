// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import type { GeneratePlanInput, Plan, PlanningEvidence, WorkoutReference } from '../model';
import { buildSeasonPlan } from './season-planner';

const generatedAt = Date.parse('2026-01-05T08:00Z');
const evidence = (overrides: Partial<PlanningEvidence> = {}): PlanningEvidence => ({
	asOf: '2026-01-04',
	sufficiency: 'supported',
	ftpWatts: 250,
	recentWeeklyMinutes: 200,
	recentWeeklyTss: 150,
	longestSessionMinutes: 90,
	...overrides
});
const input: GeneratePlanInput = {
	id: 'replan',
	goal: { id: 'race', name: 'Gran fondo', date: '2026-03-01', priority: 'A' },
	startDate: '2026-01-05',
	availability: [
		{ weekday: 2, minutes: 90 },
		{ weekday: 4, minutes: 90 },
		{ weekday: 6, minutes: 120 },
		{ weekday: 0, minutes: 120 }
	],
	weeklyMinutes: 360,
	volumeTier: 'low',
	periodization: 'linear',
	evidence: evidence()
};
const workouts: WorkoutReference[] = [
	...[30, 45, 60, 75, 90, 99].map((minutes): WorkoutReference => ({
		id: `easy-${minutes}`,
		minutes,
		intensity: 'easy',
		estimatedTss: Math.round(minutes * 0.6),
		emphasis: 'endurance'
	})),
	...[45, 60].map((minutes): WorkoutReference => ({
		id: `hard-${minutes}`,
		minutes,
		intensity: 'hard',
		estimatedTss: minutes,
		emphasis: 'threshold'
	}))
];

function generate(): Plan {
	const result = buildSeasonPlan(input, workouts, generatedAt);
	if (!result.ok) throw Error(result.error);
	return result.value;
}

/** Replan on `today` from the next day with the given current evidence. */
function replan(plan: Plan, today: string, current: PlanningEvidence, from?: string) {
	const at = Date.parse(`${today}T08:00Z`);
	const next = from ?? new Date(at + 86_400_000).toISOString().slice(0, 10);
	return buildSeasonPlan({ ...input, evidence: current }, workouts, at, undefined, {
		plan,
		from: next
	});
}

const sessionsBefore = (plan: Plan, date: string) =>
	plan.weeks.flatMap((week) => week.sessions).filter((session) => session.date < date);
const weekFrom = (plan: Plan, startDate: string) =>
	plan.weeks.find((week) => week.startDate === startDate)!;

it('stores the requested weekly limit on a new plan', () => {
	expect(generate()).toMatchObject({ weeklyMinutes: 360, revision: 1 });
});

it('keeps every session before the replanning date exactly as saved', () => {
	const plan = generate();
	const result = replan(plan, '2026-01-21', evidence({ asOf: '2026-01-20' }));
	if (!result.ok) throw Error(result.error);
	expect(sessionsBefore(result.value, '2026-01-22')).toEqual(sessionsBefore(plan, '2026-01-22'));
	expect(result.value).toMatchObject({
		revision: plan.revision + 1,
		generatedAt: plan.generatedAt,
		weeks: { length: plan.weeks.length }
	});
	expect(result.value.weeks.map((week) => week.id)).toEqual(plan.weeks.map((week) => week.id));
	expect(result.value.appliedRules.map((rule) => rule.id)).toContain('replan-start');
});

it('lowers the following weeks after less measured training, without make-up work', () => {
	const plan = generate();
	const result = replan(
		plan,
		'2026-01-25',
		evidence({ asOf: '2026-01-24', recentWeeklyMinutes: 80 })
	);
	if (!result.ok) throw Error(result.error);
	const next = weekFrom(result.value, '2026-01-26');
	// About a third of what was asked was done, so the week stays nearer to the measured 80.
	expect(next.targetMinutes).toBeLessThanOrEqual(110);
	expect(next.targetMinutes).toBeLessThan(weekFrom(plan, '2026-01-26').targetMinutes);
});

it('raises the following weeks after more measured training, within the ramp and limits', () => {
	const plan = generate();
	const result = replan(
		plan,
		'2026-01-25',
		evidence({ asOf: '2026-01-24', recentWeeklyMinutes: 330 })
	);
	if (!result.ok) throw Error(result.error);
	const next = weekFrom(result.value, '2026-01-26');
	expect(next.targetMinutes).toBeGreaterThan(weekFrom(plan, '2026-01-26').targetMinutes);
	expect(next.targetMinutes).toBeLessThanOrEqual(Math.min(360, Math.floor(330 * 1.05)));
	// Growth is measured from the athlete's actual volume, not from the reduced recovery week.
	const future = result.value.weeks.filter((week) => week.startDate >= '2026-01-26');
	expect(future.map((week) => [week.phase, week.targetMinutes])).toEqual([
		['recovery', Math.floor(330 * 0.7)],
		['build', Math.floor(330 * 1.05)],
		...future.slice(2).map((week) => ['taper', week.targetMinutes])
	]);
});

it('never adds to a saved taper week', () => {
	const plan = generate();
	const result = replan(
		plan,
		'2026-02-15',
		evidence({ asOf: '2026-02-14', recentWeeklyMinutes: 360 })
	);
	if (!result.ok) throw Error(result.error);
	for (const week of result.value.weeks.filter((item) => item.phase === 'taper')) {
		const saved = weekFrom(plan, week.startDate);
		expect(week.targetMinutes).toBeLessThanOrEqual(saved.targetMinutes);
		expect(week.targetTss ?? 0).toBeLessThanOrEqual(saved.targetTss ?? Infinity);
	}
});

it('keeps hard spacing against a kept hard session and ignores a missed one', () => {
	const plan = generate();
	const hard = plan.weeks
		.flatMap((week) => week.sessions)
		.find((session) => session.intensity === 'hard' && session.date > '2026-01-20')!;
	const from = hard.date.replace(/\d\d$/, (day) => String(Number(day) + 1).padStart(2, '0'));
	const today = hard.date;
	const kept = replan(plan, today, evidence({ asOf: today }), from);
	if (!kept.ok) throw Error(kept.error);
	const nextDay = kept.value.weeks.flatMap((week) => week.sessions).find((s) => s.date === from);
	expect(nextDay?.intensity ?? 'easy').toBe('easy');

	const missed: Plan = {
		...plan,
		weeks: plan.weeks.map((week) => ({
			...week,
			sessions: week.sessions.map((session) =>
				session.id === hard.id ? { ...session, status: 'missed' as const } : session
			)
		}))
	};
	const result = replan(missed, today, evidence({ asOf: today }), from);
	if (!result.ok) throw Error(result.error);
	// The missed session stays visible and is not rescheduled.
	expect(
		result.value.weeks.flatMap((week) => week.sessions).filter((s) => s.id === hard.id)
	).toEqual([{ ...hard, status: 'missed' }]);
});

it('is deterministic and rejects a replanning date that is not in the future', () => {
	const plan = generate();
	const current = evidence({ asOf: '2026-01-20' });
	expect(replan(plan, '2026-01-21', current)).toEqual(replan(plan, '2026-01-21', current));
	expect(replan(plan, '2026-01-21', current, '2026-01-21')).toMatchObject({ ok: false });
	expect(
		buildSeasonPlan(
			{ ...input, startDate: '2026-01-06' },
			workouts,
			Date.parse('2026-01-21T08:00Z'),
			undefined,
			{ plan, from: '2026-01-22' }
		)
	).toMatchObject({ ok: false });
});

it('keeps a future week a guardrail reduced exactly as saved', () => {
	const plan = generate();
	const guarded: Plan = {
		...plan,
		weeks: plan.weeks.map((week) =>
			week.startDate === '2026-01-26'
				? {
						...week,
						appliedRules: [
							...week.appliedRules,
							{ id: 'guardrail-weekly-load-reduction', explanation: 'Reduced.' }
						]
					}
				: week
		)
	};
	const result = replan(
		guarded,
		'2026-01-21',
		evidence({ asOf: '2026-01-20', recentWeeklyMinutes: 330 })
	);
	if (!result.ok) throw Error(result.error);
	expect(weekFrom(result.value, '2026-01-26')).toEqual(weekFrom(guarded, '2026-01-26'));
});

it('refuses to replan without a fresh measured volume rather than assume rest', () => {
	const plan = generate();
	for (const current of [
		evidence({ asOf: '2026-01-10' }),
		evidence({ asOf: '2026-01-20', recentWeeklyMinutes: null })
	])
		expect(replan(plan, '2026-01-21', current)).toMatchObject({
			ok: false,
			error: expect.stringContaining('fresh measured weekly minutes')
		});
});

it('restarts from the conservative ceiling after four weeks without any activity', () => {
	const plan = generate();
	const result = replan(
		plan,
		'2026-01-21',
		evidence({ asOf: '2026-01-21', sufficiency: 'limited', recentWeeklyMinutes: 0 })
	);
	if (!result.ok) throw Error(result.error);
	expect(result.value.appliedRules.map((rule) => rule.id)).toContain('restart-after-break');
	// A ramp from zero would leave every remaining week empty.
	const next = weekFrom(result.value, '2026-01-26');
	expect(next.targetMinutes).toBeGreaterThan(0);
	expect(next.targetMinutes).toBeLessThanOrEqual(Math.floor(90 * 1.025));
});
