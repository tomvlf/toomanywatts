// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import { EventBus } from '$lib/shared-kernel/events';
import { fixedClock } from '$lib/shared-kernel/types';
import {
	memoryDoneActivityReader,
	MemoryPlanRepository,
	memoryWorkoutCatalog
} from '../../domain/memory';
import type { Plan } from '../../domain/model';
import { PreviewRevision } from '../queries/revision-preview';
import { ChangePlanByHand } from './ChangePlanByHand';
import { GeneratePlan } from './GeneratePlan';
import { RevisePlan } from './RevisePlan';
import { UndoRevision } from './UndoRevision';

/* The three steps of one suggestion, for real: what it would do, doing it, and taking it back. */
const catalog = memoryWorkoutCatalog([
	...[30, 45, 60, 75, 90].map((minutes) => ({
		id: `easy-${minutes}`,
		minutes,
		intensity: 'easy' as const,
		estimatedTss: Math.round(minutes * 0.6)
	})),
	{ id: 'hard-60', minutes: 60, intensity: 'hard', estimatedTss: 60 }
]);
const clock = fixedClock(Date.parse('2026-01-06T08:00:00Z'));

async function setup() {
	const repo = new MemoryPlanRepository();
	const bus = new EventBus();
	const generated = await GeneratePlan(
		repo,
		catalog,
		fixedClock(Date.parse('2026-01-05T08:00:00Z')),
		bus
	)({
		id: 'plan',
		goal: { id: 'goal', name: 'Gran fondo', date: '2026-03-15', priority: 'B' },
		startDate: '2026-01-05',
		availability: [
			{ weekday: 2, minutes: 90 },
			{ weekday: 4, minutes: 90 },
			{ weekday: 6, minutes: 90 }
		],
		periodization: 'linear',
		evidence: {
			asOf: '2026-01-04',
			sufficiency: 'supported',
			ftpWatts: 250,
			recentWeeklyMinutes: 200,
			recentWeeklyTss: 150,
			longestSessionMinutes: 90
		}
	});
	if (!generated.ok) throw new Error(generated.error);
	const plan = generated.value;
	const [first, second] = plan.weeks[0]!.sessions;
	const changes = [
		{ sessionId: first!.id, to: '2026-01-07' },
		{ sessionId: second!.id, skip: true }
	];
	const latest = async () => {
		const read = await repo.get('plan');
		if (!read.ok || !read.value) throw new Error('plan missing');
		return read.value;
	};
	return { repo, bus, plan, first: first!, second: second!, changes, latest };
}
const sessions = (plan: Plan) => plan.weeks.flatMap((week) => week.sessions);
const revise = async ({ repo, bus, plan, changes }: Awaited<ReturnType<typeof setup>>) => {
	const saved = await RevisePlan(
		repo,
		catalog,
		clock,
		bus
	)({
		planId: 'plan',
		expectedRevision: plan.revision,
		changes,
		reason: 'Tired legs.',
		source: { kind: 'ai', model: 'm', toolCallId: 'call-1' }
	});
	if (!saved.ok) throw new Error(saved.error);
	return saved.value;
};

it('previews exactly what the save does, and saves nothing', async () => {
	const all = await setup();
	const { repo, plan, first, second, changes, latest } = all;
	const preview = await PreviewRevision(
		repo,
		catalog,
		memoryDoneActivityReader([]),
		clock
	)({ planId: 'plan', expectedRevision: plan.revision, changes });
	if (!preview.ok) throw new Error(preview.error);
	expect(await latest()).toEqual(plan);
	expect(preview.value.weeks).toHaveLength(1);
	expect(preview.value.sessions.map(({ id, from, to }) => [id, from.date, to.date])).toEqual([
		[first.id, first.date, '2026-01-07'],
		[second.id, second.date, second.date]
	]);
	expect(preview.value.sessions[1]!.to.session.skipped).toBe(true);

	const { audit } = await revise(all);
	expect(audit.overriddenRules).toEqual(preview.value.overridden);
	expect(audit.missedSessionIds).toEqual([second.id]);
	const stale = await PreviewRevision(
		repo,
		catalog,
		memoryDoneActivityReader([]),
		clock
	)({ planId: 'plan', expectedRevision: plan.revision, changes });
	expect(stale.ok).toBe(false);
	const now = await PreviewRevision(
		repo,
		catalog,
		memoryDoneActivityReader([]),
		clock
	)({ planId: 'plan', changes: [{ sessionId: changes[0]!.sessionId, skip: true }] });
	expect(now.ok && now.value.revision).toBe(plan.revision + 1);
});

it('puts back only what the revision changed, as a new audited revision', async () => {
	const all = await setup();
	const { repo, bus, plan, latest } = all;
	const events: string[] = [];
	bus.on('PlanRevised', ({ source }) => events.push(source));
	const { undo } = await revise(all);
	// Another day the athlete changes in between stays changed.
	const later = plan.weeks[1]!.sessions[0]!;
	const byHand = await ChangePlanByHand(
		repo,
		catalog,
		clock,
		bus
	)('plan', {
		kind: 'skip',
		sessionId: later.id
	});
	expect(byHand.ok).toBe(true);

	const undone = await UndoRevision(repo, clock, bus)(undo!);
	expect(undone).toEqual({ ok: true, value: { planRevision: plan.revision + 3 } });
	const now = await latest();
	expect(now.weeks[0]).toEqual(plan.weeks[0]);
	expect(sessions(now).find((item) => item.id === later.id)!.status).toBe('missed');
	expect(events).toEqual(['ai', 'athlete', 'athlete']);
	const audit = await repo.listAudit('plan');
	expect(audit.ok && audit.value.at(-1)).toMatchObject({
		kind: 'plan-adapted',
		appliedRules: [{ id: 'athlete-undo' }]
	});
});

it('refuses once a session was changed again, twice, or when its day is over', async () => {
	const all = await setup();
	const { repo, bus, first } = all;
	const { undo } = await revise(all);
	const late = await UndoRevision(repo, fixedClock(Date.parse('2026-01-20T08:00:00Z')), bus)(undo!);
	expect(late).toEqual({ ok: false, error: 'That day is over.' });
	await ChangePlanByHand(
		repo,
		catalog,
		clock,
		bus
	)('plan', {
		kind: 'move',
		sessionId: first.id,
		to: '2026-01-09'
	});
	expect(await UndoRevision(repo, clock, bus)(undo!)).toEqual({
		ok: false,
		error: 'Your plan has changed since. Change it in the Calendar.'
	});
});

it('knows no way back for a replayed call', async () => {
	const all = await setup();
	await revise(all);
	expect((await revise(all)).undo).toBeNull();
});
