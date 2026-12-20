// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import { EventBus } from '$lib/shared-kernel/events';
import { err, fixedClock } from '$lib/shared-kernel/types';
import {
	MemoryPlanRepository,
	memoryPlanningHistoryReader,
	memoryWorkoutCatalog
} from '../../domain/memory';
import type { GeneratePlanInput, Plan, PlanningEvidence } from '../../domain/model';
import { GeneratePlan } from './GeneratePlan';
import { ReplanFutureWeeks } from './ReplanFutureWeeks';

const generatedEvidence: PlanningEvidence = {
	asOf: '2026-01-04',
	sufficiency: 'supported',
	ftpWatts: 250,
	recentWeeklyMinutes: 200,
	recentWeeklyTss: 150,
	longestSessionMinutes: 90
};
const input: GeneratePlanInput = {
	id: 'plan',
	goal: { id: 'goal', name: 'Gran fondo', date: '2026-03-15', priority: 'B' },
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
	evidence: generatedEvidence
};
const catalog = memoryWorkoutCatalog([
	...[30, 45, 60, 75, 90, 99].map((minutes) => ({
		id: `easy-${minutes}`,
		minutes,
		intensity: 'easy' as const,
		estimatedTss: Math.round(minutes * 0.6)
	})),
	{ id: 'hard-60', minutes: 60, intensity: 'hard', estimatedTss: 60 }
]);
const at = (date: string) => fixedClock(Date.parse(`${date}T12:00:00Z`));
const trigger = { id: 'review:1', explanation: 'Coach replanned after saved review review:1.' };

async function seed(repo = new MemoryPlanRepository()) {
	const generated = await GeneratePlan(
		repo,
		catalog,
		fixedClock(Date.parse('2026-01-05T08:00:00Z')),
		new EventBus()
	)(input);
	if (!generated.ok) throw Error(generated.error);
	return { repo, plan: generated.value };
}

function replan(
	repo: MemoryPlanRepository,
	today: string,
	history: PlanningEvidence[],
	bus = new EventBus()
) {
	return ReplanFutureWeeks(
		repo,
		memoryPlanningHistoryReader(history),
		catalog,
		at(today),
		bus
	)('plan', trigger);
}

const sessionsUntil = (plan: Plan, date: string) =>
	plan.weeks.flatMap((week) => week.sessions).filter((session) => session.date <= date);

it('raises later weeks automatically after more training and saves before emitting', async () => {
	const { repo, plan } = await seed();
	const bus = new EventBus();
	const events: unknown[] = [];
	bus.on('PlanReplanned', async (event) => {
		const saved = await repo.get('plan');
		expect(saved.ok && saved.value?.revision).toBe(event.revision);
		events.push(event);
	});
	const result = await replan(
		repo,
		'2026-01-21',
		[{ ...generatedEvidence, asOf: '2026-01-20', recentWeeklyMinutes: 320 }],
		bus
	);
	if (!result.ok) throw Error(result.error);
	expect(result.value).toMatchObject({ planRevision: 2, skipped: null });
	const saved = (await repo.get('plan')) as { ok: true; value: Plan };
	// Today and earlier are unchanged; the next full week grows from measured volume.
	expect(sessionsUntil(saved.value, '2026-01-21')).toEqual(sessionsUntil(plan, '2026-01-21'));
	const nextWeek = (p: Plan) => p.weeks.find((week) => week.startDate === '2026-01-26')!;
	expect(nextWeek(saved.value).targetMinutes).toBeGreaterThan(nextWeek(plan).targetMinutes);
	expect(saved.value.evidence.recentWeeklyMinutes).toBe(320);
	const audit = result.value.audit!;
	expect(audit).toMatchObject({ kind: 'plan-adapted', fromRevision: 1, toRevision: 2 });
	expect(audit.changedSessionIds.length).toBeGreaterThan(0);
	expect(audit.appliedRules[0]).toMatchObject({ id: 'plan-replanned' });
	expect(audit.appliedRules[0].explanation).toContain('Week of 2026-01-26');
	expect(audit.changes).toContainEqual(
		expect.stringMatching(/^Week of 2026-01-26: target \d+ became \d+ minutes\.$/)
	);
	expect(audit.appliedRules.map((rule) => rule.id)).toContain('replan-start');
	expect(events).toHaveLength(1);
});

it('lowers later weeks after less training and never adds make-up work', async () => {
	const { repo, plan } = await seed();
	const result = await replan(repo, '2026-01-21', [
		{ ...generatedEvidence, asOf: '2026-01-20', recentWeeklyMinutes: 60 }
	]);
	if (!result.ok) throw Error(result.error);
	const saved = (await repo.get('plan')) as { ok: true; value: Plan };
	const minutes = (p: Plan) =>
		p.weeks
			.flatMap((week) => week.sessions)
			.filter((session) => session.date > '2026-01-21')
			.reduce((sum, session) => sum + session.minutes, 0);
	expect(minutes(saved.value)).toBeLessThan(minutes(plan));
});

it('replays a trigger and writes nothing when the result is unchanged', async () => {
	const { repo } = await seed();
	const history = [{ ...generatedEvidence, asOf: '2026-01-20', recentWeeklyMinutes: 320 }];
	const first = await replan(repo, '2026-01-21', history);
	const again = await replan(repo, '2026-01-21', history);
	expect(again).toEqual(first);
	const other = await ReplanFutureWeeks(
		repo,
		memoryPlanningHistoryReader(history),
		catalog,
		at('2026-01-21'),
		new EventBus()
	)('plan', { id: 'review:2', explanation: 'Second review.' });
	expect(other).toMatchObject({ ok: true, value: { planRevision: 2, audit: null } });
});

it('keeps the plan without fresh measured volume instead of assuming rest', async () => {
	const { repo } = await seed();
	for (const history of [
		[],
		[{ ...generatedEvidence, asOf: '2026-01-10' }],
		[{ ...generatedEvidence, asOf: '2026-01-20', recentWeeklyMinutes: null }],
		// An unparseable date must not slip through as fresh (NaN comparisons are
		// always false), and neither must a future-dated one.
		[{ ...generatedEvidence, asOf: 'not-a-date' }],
		[{ ...generatedEvidence, asOf: '2026-01-22' }]
	]) {
		const result = await replan(repo, '2026-01-21', history);
		expect(result).toMatchObject({
			ok: true,
			value: { planRevision: 1, audit: null, skipped: expect.stringContaining('ride') }
		});
	}
});

it('uses the highest weekly target as the limit of a plan saved before limits were stored', async () => {
	const { repo, plan } = await seed();
	const legacy: Plan = { ...plan, revision: 2 };
	delete (legacy as { weeklyMinutes?: number }).weeklyMinutes;
	await repo.saveAdapted(
		legacy,
		{
			id: 'legacy',
			planId: 'plan',
			at: 0,
			kind: 'plan-adapted',
			fromRevision: 1,
			toRevision: 2,
			missedSessionIds: [],
			changedSessionIds: [],
			explanation: '',
			confidence: 'medium',
			appliedRules: [],
			unavailableRules: []
		},
		1
	);
	const result = await replan(repo, '2026-01-21', [
		{ ...generatedEvidence, asOf: '2026-01-20', recentWeeklyMinutes: 900 }
	]);
	if (!result.ok) throw Error(result.error);
	const limit = Math.max(...plan.weeks.map((week) => week.targetMinutes));
	const saved = (await repo.get('plan')) as { ok: true; value: Plan };
	expect(saved.value.weeks.every((week) => week.targetMinutes <= limit)).toBe(true);
	expect(result.value.audit?.appliedRules.map((rule) => rule.id)).toContain('legacy-weekly-limit');
});

it('replans a plan capped only by its days from those days, with no legacy stand-in', async () => {
	const { repo, plan } = await seed();
	const daysOnly: Plan = { ...plan, revision: 2 };
	delete (daysOnly as { weeklyMinutes?: number }).weeklyMinutes;
	delete (daysOnly as { volumeTier?: string }).volumeTier;
	await repo.saveAdapted(
		daysOnly,
		{
			id: 'days-only',
			planId: 'plan',
			at: 0,
			kind: 'plan-adapted',
			fromRevision: 1,
			toRevision: 2,
			missedSessionIds: [],
			changedSessionIds: [],
			explanation: '',
			confidence: 'medium',
			appliedRules: [],
			unavailableRules: []
		},
		1
	);
	const result = await replan(repo, '2026-01-21', [
		{ ...generatedEvidence, asOf: '2026-01-20', recentWeeklyMinutes: 900 }
	]);
	if (!result.ok) throw Error(result.error);
	const ids = result.value.audit?.appliedRules.map((rule) => rule.id) ?? [];
	expect(ids).not.toContain('legacy-weekly-limit');
	const days = plan.availability.reduce((sum, day) => sum + day.minutes, 0);
	const saved = (await repo.get('plan')) as { ok: true; value: Plan };
	expect(saved.value).not.toHaveProperty('volumeTier');
	expect(saved.value.weeks.every((week) => week.targetMinutes <= days)).toBe(true);
});

it('reports storage and history failures without writing', async () => {
	const { repo } = await seed();
	const failing = await ReplanFutureWeeks(
		repo,
		{ get: async () => err('disk') },
		catalog,
		at('2026-01-21'),
		new EventBus()
	)('plan', trigger);
	expect(failing).toEqual(err('Cannot read training history: disk'));
	expect(await replan(repo, '2026-03-15', [])).toMatchObject({
		ok: true,
		value: { skipped: 'No training days remain before the goal.' }
	});
	await repo.saveAdapted(
		{
			...((await repo.get('plan')) as { ok: true; value: Plan }).value,
			availability: [],
			revision: 2
		},
		{
			id: 'no-availability',
			planId: 'plan',
			at: 0,
			kind: 'plan-adapted',
			fromRevision: 1,
			toRevision: 2,
			missedSessionIds: [],
			changedSessionIds: [],
			explanation: '',
			confidence: 'medium',
			appliedRules: [],
			unavailableRules: []
		},
		1
	);
	expect(await replan(repo, '2026-01-21', [])).toMatchObject({
		ok: true,
		value: { planRevision: 2, skipped: 'The saved plan has no weekly availability to replan.' }
	});
	const missing = await ReplanFutureWeeks(
		new MemoryPlanRepository(),
		memoryPlanningHistoryReader([]),
		catalog,
		at('2026-01-21'),
		new EventBus()
	)('plan', trigger);
	expect(missing).toEqual(err('Plan plan was not found.'));
});
