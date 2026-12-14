// SPDX-License-Identifier: Apache-2.0
import { expect, it, vi } from 'vitest';
import { EventBus } from '$lib/shared-kernel/events';
import { fixedClock } from '$lib/shared-kernel/types';
import {
	MemoryPlanRepository,
	memoryPlanningHistoryReader,
	memoryWorkoutCatalog
} from '../../domain/memory';
import type { GeneratePlanInput, PlanningEvidence } from '../../domain/model';
import type { PlanRepository } from '../../domain/ports';
import { addDays, daysBetween } from '../../domain/services/dates';
import { GeneratePlan } from './GeneratePlan';
import { GetTodaysSession } from './GetTodaysSession';
import { RefreshPlanEvidence } from './RefreshPlanEvidence';

const generatedEvidence: PlanningEvidence = {
	asOf: '2026-01-01',
	sufficiency: 'supported',
	ftpWatts: 250,
	recentWeeklyMinutes: 210,
	recentWeeklyTss: 150,
	longestSessionMinutes: 60
};
const input: GeneratePlanInput = {
	id: 'plan',
	goal: { id: 'goal', name: 'Mountain fondo', date: '2026-04-01', priority: 'A' },
	startDate: '2026-01-01',
	availability: [
		{ weekday: 0, minutes: 90 },
		{ weekday: 2, minutes: 75 },
		{ weekday: 4, minutes: 75 },
		{ weekday: 6, minutes: 180 }
	],
	weeklyMinutes: 360,
	volumeTier: 'low',
	periodization: 'linear',
	evidence: generatedEvidence
};
const catalog = memoryWorkoutCatalog([
	{ id: 'easy-15', minutes: 15, intensity: 'easy', estimatedTss: 8 },
	{ id: 'endurance', minutes: 30, intensity: 'easy', estimatedTss: 20 },
	{ id: 'endurance-60', minutes: 60, intensity: 'easy', estimatedTss: 40 },
	{ id: 'threshold', minutes: 30, intensity: 'hard', estimatedTss: 35 }
]);
const planClock = fixedClock(Date.parse('2026-01-01T10:00:00Z'));
const noon = (date: string) => fixedClock(Date.parse(`${date}T12:00:00Z`));

/** Save a supported plan and return its first hard session at least ten days after its evidence. */
async function seedSupportedPlan(repo: MemoryPlanRepository) {
	const generated = await GeneratePlan(repo, catalog, planClock, new EventBus())(input);
	if (!generated.ok) throw Error(generated.error);
	const hard = generated.value.weeks
		.flatMap((week) => week.sessions)
		.find(
			(session) =>
				session.intensity === 'hard' && daysBetween(generatedEvidence.asOf!, session.date) >= 10
		);
	if (!hard) throw Error('Fixture plan has no hard session ten days after its evidence.');
	return { plan: generated.value, hard };
}

const reviewed = {
	id: 'review:1',
	explanation: 'Coach checked the plan after saved session review review:1.'
};

it('keeps a later hard session available once a review rereads recent evidence', async () => {
	const repo = new MemoryPlanRepository();
	const { plan, hard } = await seedSupportedPlan(repo);
	// The athlete kept recording: Analysis now has a supported snapshot from the day before.
	const recent = { ...generatedEvidence, asOf: addDays(hard.date, -1), recentWeeklyMinutes: 240 };
	const clock = noon(hard.date);

	// Without a refresh the generation-time snapshot is stale by then.
	const stale = await GetTodaysSession(repo, clock, new EventBus())(plan.id);
	expect(stale.ok && stale.value.appliedRules.map((rule) => rule.id)).toContain(
		'missing-or-limited-evidence'
	);
	expect(stale.ok && stale.value.session).toBeNull();

	const refreshed = await RefreshPlanEvidence(
		repo,
		memoryPlanningHistoryReader([recent]),
		clock,
		new EventBus()
	)(plan.id, reviewed);
	expect(refreshed.ok && refreshed.value.planRevision).toBe(plan.revision + 1);

	const today = await GetTodaysSession(repo, clock, new EventBus())(plan.id);
	expect(today.ok).toBe(true);
	if (!today.ok) return;
	expect(today.value.appliedRules.map((rule) => rule.id)).not.toContain(
		'missing-or-limited-evidence'
	);
	expect(today.value.session?.id).toBe(hard.id);
	expect(today.value.confidence).toBe(plan.confidence);
});

it('changes only the evidence and saves the revision with its audit before emitting', async () => {
	const repo = new MemoryPlanRepository();
	const { plan } = await seedSupportedPlan(repo);
	const recent = { ...generatedEvidence, asOf: '2026-01-20', ftpWatts: 260 };
	const bus = new EventBus();
	const events: unknown[] = [];
	bus.on('PlanEvidenceRefreshed', async (event) => {
		const saved = await repo.get(plan.id);
		expect(saved.ok && saved.value?.revision).toBe(event.revision);
		events.push(event);
	});
	const refresh = RefreshPlanEvidence(
		repo,
		memoryPlanningHistoryReader([recent]),
		noon('2026-01-21'),
		bus
	);

	const first = await refresh(plan.id, reviewed);
	const replay = await refresh(plan.id, reviewed);

	expect(first.ok).toBe(true);
	if (!first.ok) return;
	expect(replay).toEqual(first);
	const saved = await repo.get(plan.id);
	expect(saved.ok && saved.value).toEqual({
		...plan,
		revision: plan.revision + 1,
		evidence: recent
	});
	expect(first.value.audit).toMatchObject({
		id: 'plan:evidence:review%3A1',
		kind: 'plan-adapted',
		fromRevision: plan.revision,
		toRevision: plan.revision + 1,
		missedSessionIds: [],
		changedSessionIds: []
	});
	expect(first.value.audit?.explanation).toContain(reviewed.explanation);
	expect(first.value.audit?.explanation).toContain(
		'ride powerTSS evidence dated 2026-01-20 (was 2026-01-01)'
	);
	await vi.waitFor(() => expect(events).toHaveLength(1));
	expect(events[0]).toEqual({
		id: first.value.audit?.id,
		planId: plan.id,
		revision: plan.revision + 1,
		auditId: first.value.audit?.id
	});
	const audit = await repo.listAudit(plan.id);
	expect(audit.ok && audit.value.filter((entry) => entry.kind === 'plan-adapted')).toHaveLength(1);
});

it('writes nothing when Analysis has no newer evidence or no history for the sport', async () => {
	const repo = new MemoryPlanRepository();
	const { plan } = await seedSupportedPlan(repo);
	const bus = new EventBus();
	const emitted = vi.fn();
	bus.on('PlanEvidenceRefreshed', emitted);
	const run = (history: readonly PlanningEvidence[]) =>
		RefreshPlanEvidence(
			repo,
			memoryPlanningHistoryReader(history),
			planClock,
			bus
		)(plan.id, reviewed);

	expect(await run([generatedEvidence])).toEqual({
		ok: true,
		value: { planRevision: plan.revision, audit: null }
	});
	// A missing sport is never zeroed: the stored snapshot ages out on its own.
	expect(await run([{ ...generatedEvidence, sport: 'run', loadMethod: 'rTSS' }])).toEqual({
		ok: true,
		value: { planRevision: plan.revision, audit: null }
	});
	expect(await repo.get(plan.id)).toEqual({ ok: true, value: plan });
	expect(emitted).not.toHaveBeenCalled();
});

it('also refreshes additional sport histories by their own sport', async () => {
	const repo = new MemoryPlanRepository();
	const { plan } = await seedSupportedPlan(repo);
	const runEvidence: PlanningEvidence = {
		...generatedEvidence,
		sport: 'run',
		loadMethod: 'rTSS',
		calibrated: true,
		ftpWatts: null
	};
	const withRun = { ...plan, id: 'multi', sportEvidence: [runEvidence] };
	expect(
		(
			await repo.saveGenerated(withRun, {
				id: 'multi:generated:1',
				planId: 'multi',
				at: plan.generatedAt,
				kind: 'plan-generated',
				explanation: 'Seed plan',
				confidence: plan.confidence,
				appliedRules: []
			})
		).ok
	).toBe(true);
	const newerRun = { ...runEvidence, asOf: '2026-01-19' };

	const result = await RefreshPlanEvidence(
		repo,
		memoryPlanningHistoryReader([newerRun]),
		noon('2026-01-20'),
		new EventBus()
	)('multi', reviewed);

	expect(result.ok).toBe(true);
	const saved = await repo.get('multi');
	expect(saved.ok && saved.value?.evidence).toEqual(generatedEvidence);
	expect(saved.ok && saved.value?.sportEvidence).toEqual([newerRun]);
});

it('keeps stale history stale: a refresh never makes old recordings look recent', async () => {
	const repo = new MemoryPlanRepository();
	const { plan, hard } = await seedSupportedPlan(repo);
	const clock = noon(hard.date);
	const older = { ...generatedEvidence, asOf: addDays(hard.date, -8) };
	const refreshed = await RefreshPlanEvidence(
		repo,
		memoryPlanningHistoryReader([older]),
		clock,
		new EventBus()
	)(plan.id, reviewed);
	expect(refreshed.ok).toBe(true);

	const today = await GetTodaysSession(repo, clock, new EventBus())(plan.id);
	expect(today.ok && today.value.session).toBeNull();
	expect(today.ok && today.value.appliedRules.map((rule) => rule.id)).toContain(
		'missing-or-limited-evidence'
	);
});

it('reports invalid input, read failures and revision conflicts without an event', async () => {
	const repo = new MemoryPlanRepository();
	const { plan } = await seedSupportedPlan(repo);
	const bus = new EventBus();
	const emitted = vi.fn();
	bus.on('PlanEvidenceRefreshed', emitted);
	const recent = memoryPlanningHistoryReader([{ ...generatedEvidence, asOf: '2026-01-20' }]);

	expect(await RefreshPlanEvidence(repo, recent, planClock, bus)(' ', reviewed)).toMatchObject({
		ok: false
	});
	expect(
		await RefreshPlanEvidence(repo, recent, planClock, bus)(plan.id, { id: '', explanation: 'x' })
	).toMatchObject({ ok: false });
	expect(
		await RefreshPlanEvidence(repo, recent, fixedClock(Number.NaN), bus)(plan.id, reviewed)
	).toEqual({
		ok: false,
		error: 'Cannot refresh plan evidence: clock must supply a valid timestamp.'
	});
	expect(await RefreshPlanEvidence(repo, recent, planClock, bus)('missing', reviewed)).toEqual({
		ok: false,
		error: 'Plan missing was not found.'
	});
	expect(
		await RefreshPlanEvidence(
			repo,
			memoryPlanningHistoryReader({ error: 'storage closed' }),
			planClock,
			bus
		)(plan.id, reviewed)
	).toEqual({ ok: false, error: 'Cannot read training history: storage closed' });

	// Another writer advances the plan between this command's read and its save.
	const racing: PlanRepository = Object.create(repo);
	racing.get = async (id) => {
		const read = await repo.get(id);
		await repo.saveAdapted(
			{ ...plan, revision: plan.revision + 1 },
			{
				id: 'plan:adaptation:other',
				planId: plan.id,
				at: 0,
				kind: 'plan-adapted',
				fromRevision: plan.revision,
				toRevision: plan.revision + 1,
				missedSessionIds: [],
				changedSessionIds: [],
				explanation: 'other',
				confidence: plan.confidence,
				appliedRules: [],
				unavailableRules: []
			},
			plan.revision
		);
		return read;
	};
	const conflict = await RefreshPlanEvidence(racing, recent, planClock, bus)(plan.id, reviewed);
	expect(conflict.ok).toBe(false);
	expect(!conflict.ok && conflict.error).toContain('Cannot save refreshed plan evidence');
	expect(emitted).not.toHaveBeenCalled();
});
