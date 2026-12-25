// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import { EventBus } from '$lib/shared-kernel/events';
import { err, fixedClock, ok } from '$lib/shared-kernel/types';
import { MemoryPlanRepository, memoryWorkoutCatalog } from '../../domain/memory';
import type { GeneratePlanInput, Plan, PlanningEvidence, PlannedSession } from '../../domain/model';
import { GeneratePlan } from './GeneratePlan';
import { MAX_REVISE_CHANGES, RevisePlan, type RevisePlanInput } from './RevisePlan';
import '../../domain/events';

const evidence: PlanningEvidence = {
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
	evidence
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

const firstPlanned = (plan: Plan): PlannedSession => {
	const session = plan.weeks.flatMap((week) => week.sessions).find((s) => s.status === 'planned');
	if (!session) throw Error('fixture plan has no planned session');
	return session;
};

const weekOf = (plan: Plan, sessionId: string) =>
	plan.weeks.find((week) => week.sessions.some((s) => s.id === sessionId))!;

function command(plan: Plan, overrides: Partial<RevisePlanInput> = {}): RevisePlanInput {
	const session = firstPlanned(plan);
	const target = session.workoutId === 'hard-60' ? 'easy-45' : 'hard-60';
	return {
		planId: plan.id,
		expectedRevision: plan.revision,
		changes: [{ sessionId: session.id, workoutId: target }],
		reason: 'The athlete asked for a harder Tuesday.',
		source: { kind: 'ai', model: 'mistral-large-latest', toolCallId: 'call-1' },
		...overrides
	};
}

it('swaps a planned session, advances the revision and audits the AI source', async () => {
	const { repo, plan } = await seed();
	const bus = new EventBus();
	const events: string[] = [];
	bus.on('PlanRevised', () => events.push('revised'));
	const session = firstPlanned(plan);
	const before = weekOf(plan, session.id);
	const target = session.workoutId === 'hard-60' ? 'easy-45' : 'hard-60';
	const reference = {
		'easy-45': { minutes: 45, estimatedTss: 27 },
		'hard-60': { minutes: 60, estimatedTss: 60 }
	}[target]!;

	const result = await RevisePlan(
		repo,
		catalog,
		fixedClock(Date.parse('2026-01-06T08:00:00Z')),
		bus
	)(command(plan));
	expect(result.ok).toBe(true);
	if (!result.ok) return;
	expect(result.value.planRevision).toBe(plan.revision + 1);
	expect(result.value.audit.source).toEqual({
		kind: 'ai',
		model: 'mistral-large-latest',
		toolCallId: 'call-1'
	});
	expect(result.value.audit.changedSessionIds).toEqual([session.id]);
	expect(result.value.audit.appliedRules.map((rule) => rule.id)).toContain('ai-revision');
	expect(events).toEqual(['revised']);

	const saved = await repo.get(plan.id);
	expect(saved.ok && saved.value?.revision).toBe(plan.revision + 1);
	const swapped = saved.ok && saved.value ? firstPlanned(saved.value) : null;
	expect(swapped?.workoutId).toBe(target);
	expect(swapped?.minutes).toBe(reference.minutes);
	expect(swapped?.estimatedTss).toBe(reference.estimatedTss);
	expect(swapped?.appliedRules.map((rule) => rule.id)).toContain('ai-revision');
	// Week totals follow the substitution.
	const after = saved.ok && saved.value ? weekOf(saved.value, session.id) : null;
	expect(after?.scheduledMinutes).toBe(
		before.scheduledMinutes - session.minutes + reference.minutes
	);
	// The audit trail holds exactly one entry for this tool call.
	const audit = await repo.listAudit(plan.id);
	expect(audit.ok && audit.value.filter((entry) => entry.id.endsWith('call-1'))).toHaveLength(1);
});

it('refuses a stale expected revision', async () => {
	const { repo, plan } = await seed();
	const result = await RevisePlan(
		repo,
		catalog,
		fixedClock(0),
		new EventBus()
	)(command(plan, { expectedRevision: plan.revision - 1 }));
	expect(result).toEqual(err('The plan changed since it was read; read it again before revising.'));
});

it('refuses unknown sessions, unknown workouts and no-op swaps', async () => {
	const { repo, plan } = await seed();
	const session = firstPlanned(plan);
	const revise = RevisePlan(repo, catalog, fixedClock(0), new EventBus());
	expect(
		await revise(command(plan, { changes: [{ sessionId: 'nope', workoutId: 'hard-60' }] }))
	).toEqual(err(`Session nope was not found in plan ${plan.id}.`));
	expect(
		await revise(command(plan, { changes: [{ sessionId: session.id, workoutId: 'nope' }] }))
	).toEqual(err('Workout nope is not in the catalog.'));
	expect(
		await revise(
			command(plan, { changes: [{ sessionId: session.id, workoutId: session.workoutId }] })
		)
	).toEqual(err(`Session ${session.id} already uses workout ${session.workoutId}.`));
});

it('refuses to revise a session that is no longer planned', async () => {
	const { repo, plan } = await seed();
	const session = firstPlanned(plan);
	const completed: Plan = {
		...plan,
		id: 'plan-completed',
		weeks: plan.weeks.map((week) => ({
			...week,
			sessions: week.sessions.map((s) =>
				s.id === session.id ? { ...s, status: 'completed' as const } : s
			)
		}))
	};
	const seeded = await repo.saveGenerated(completed, {
		id: 'plan-completed:generated',
		planId: completed.id,
		at: 0,
		kind: 'plan-generated',
		explanation: 'fixture',
		confidence: completed.confidence,
		appliedRules: []
	});
	expect(seeded.ok).toBe(true);
	const target = session.workoutId === 'hard-60' ? 'easy-45' : 'hard-60';
	const result = await RevisePlan(
		repo,
		catalog,
		fixedClock(0),
		new EventBus()
	)({
		planId: completed.id,
		expectedRevision: completed.revision,
		changes: [{ sessionId: session.id, workoutId: target }],
		reason: 'The athlete asked for a harder Tuesday.',
		source: { kind: 'ai', model: 'mistral-large-latest', toolCallId: 'call-1' }
	});
	expect(result).toEqual(
		err(`Session ${session.id} is completed; only planned sessions can be revised.`)
	);
});

it('returns the earlier audit on a replayed tool call without writing twice', async () => {
	const { repo, plan } = await seed();
	const revise = RevisePlan(
		repo,
		catalog,
		fixedClock(Date.parse('2026-01-06T08:00:00Z')),
		new EventBus()
	);
	const first = await revise(command(plan));
	expect(first.ok).toBe(true);
	const replay = await revise(command(plan));
	expect(first.ok && replay).toEqual(first.ok && ok({ ...first.value, undo: null }));
	const saved = await repo.get(plan.id);
	expect(saved.ok && saved.value?.revision).toBe(plan.revision + 1);
	const audit = await repo.listAudit(plan.id);
	expect(audit.ok && audit.value.filter((entry) => entry.kind === 'plan-adapted')).toHaveLength(1);
});

it('validates the command before touching storage', async () => {
	const { repo, plan } = await seed();
	const revise = RevisePlan(repo, catalog, fixedClock(0), new EventBus());
	const base = command(plan);
	expect((await revise({ ...base, planId: ' ' })).ok).toBe(false);
	expect((await revise({ ...base, changes: [] })).ok).toBe(false);
	expect(
		(
			await revise({
				...base,
				changes: Array.from({ length: MAX_REVISE_CHANGES + 1 }, (_, i) => ({
					sessionId: `s${i}`,
					workoutId: 'hard-60'
				}))
			})
		).ok
	).toBe(false);
	expect(
		(
			await revise({
				...base,
				changes: [
					{ sessionId: 's1', workoutId: 'hard-60' },
					{ sessionId: 's1', workoutId: 'easy-45' }
				]
			})
		).ok
	).toBe(false);
	expect((await revise({ ...base, reason: ' ' })).ok).toBe(false);
	expect((await revise({ ...base, source: { kind: 'ai', model: '', toolCallId: 'c' } })).ok).toBe(
		false
	);
	expect((await revise({ ...base, planId: 'missing' })).ok).toBe(false);
});

it('names every coach rule a harder revision goes past, and none for an easier one', async () => {
	const { repo, plan } = await seed();
	const [first, second] = plan.weeks[1]!.sessions;
	const clock = fixedClock(Date.parse('2026-01-06T08:00:00Z'));
	const eased: Plan = {
		...plan,
		id: 'eased',
		weeks: plan.weeks.map((week) => ({
			...week,
			sessions: week.sessions.map((session) =>
				session.id === first!.id
					? {
							...session,
							date: second!.date,
							intensity: 'easy' as const,
							workoutId: 'easy-30',
							minutes: 30,
							appliedRules: [{ id: 'guardrail-soreness', explanation: 'Sore.' }]
						}
					: session.id === second!.id
						? { ...session, intensity: 'hard' as const, workoutId: 'hard-60', minutes: 60 }
						: session
			)
		}))
	};
	const seeded = await repo.saveGenerated(eased, {
		id: 'eased:generated',
		planId: 'eased',
		at: 0,
		kind: 'plan-generated',
		explanation: 'fixture',
		confidence: 'medium',
		appliedRules: []
	});
	expect(seeded.ok).toBe(true);
	const revise = RevisePlan(repo, catalog, clock, new EventBus());
	const harder = await revise(
		command(eased, { changes: [{ sessionId: first!.id, workoutId: 'hard-60' }] })
	);
	if (!harder.ok) throw Error(harder.error);
	const ids = harder.value.audit.overriddenRules?.map(({ id }) => id);
	expect(ids).toEqual(expect.arrayContaining(['guardrail-soreness', 'hard-spacing']));
	expect(harder.value.audit.explanation).toContain('Overrides hard-spacing');

	const saved = await repo.get('eased');
	if (!saved.ok || !saved.value) throw Error('plan missing');
	const easier = await revise(
		command(saved.value, {
			changes: [{ sessionId: first!.id, workoutId: 'easy-30' }],
			source: { kind: 'ai', model: 'm', toolCallId: 'call-2' }
		})
	);
	expect(easier.ok && easier.value.audit.overriddenRules).toEqual([]);
});

it('refuses to revise a planned session of an earlier day', async () => {
	const { repo, plan } = await seed();
	const session = firstPlanned(plan);
	const result = await RevisePlan(
		repo,
		catalog,
		fixedClock(Date.parse('2026-02-20T08:00:00Z')),
		new EventBus()
	)(command(plan));
	expect(result).toEqual(
		err(`Session ${session.id} is in the past; only today and later can be revised.`)
	);
});
