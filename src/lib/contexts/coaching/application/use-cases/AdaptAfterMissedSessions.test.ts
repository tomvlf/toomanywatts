// SPDX-License-Identifier: Apache-2.0
import { expect, it, vi } from 'vitest';
import { EventBus } from '$lib/shared-kernel/events';
import { err, fixedClock, ok } from '$lib/shared-kernel/types';
import {
	MemoryPlanRepository,
	memoryAdaptationEvidenceReader,
	memoryWorkoutCatalog
} from '../../domain/memory';
import type { AdaptationEvidence } from '../../domain/model';
import { GeneratePlan } from './GeneratePlan';
import { AdaptAfterMissedSessions } from './AdaptAfterMissedSessions';

const input = {
	id: 'plan',
	startDate: '2026-01-01',
	goal: { id: 'goal', name: 'Fondo', date: '2026-03-01', priority: 'A' as const },
	availability: [
		{ weekday: 2, minutes: 60 },
		{ weekday: 4, minutes: 60 },
		{ weekday: 6, minutes: 60 }
	],
	weeklyMinutes: 240,
	volumeTier: 'low' as const,
	periodization: 'linear' as const,
	evidence: {
		asOf: '2026-01-01',
		sufficiency: 'supported' as const,
		ftpWatts: 200,
		recentWeeklyMinutes: 180,
		recentWeeklyTss: 140,
		longestSessionMinutes: 60
	}
};
const workouts = memoryWorkoutCatalog([
	{ id: 'easy-30', minutes: 30, intensity: 'easy' as const, estimatedTss: 20 },
	{ id: 'hard-30', minutes: 30, intensity: 'hard' as const, estimatedTss: 35 }
]);
const emptyEvidence: AdaptationEvidence = {
	recordings: [],
	wellness: [],
	recordingsComplete: false,
	wellnessComplete: false
};

it('saves the adapted plan and reasoning before emitting, then makes the same request idempotent', async () => {
	const repo = new MemoryPlanRepository();
	const generated = await GeneratePlan(
		repo,
		workouts,
		fixedClock(Date.parse('2026-01-01T10:00:00Z')),
		new EventBus()
	)(input);
	if (!generated.ok) throw Error(generated.error);
	const missed = generated.value.weeks
		.flatMap((week) => week.sessions)
		.find((session) => session.date === '2026-01-06');
	expect(missed).toBeDefined();
	if (!missed) return;

	const bus = new EventBus();
	const emit = vi.fn();
	bus.on('PlanAdapted', (event) => {
		emit(event);
		expect(repo.saveAdapted).toHaveBeenCalledOnce();
	});
	const getEvidence = vi.fn(async () => ok(emptyEvidence));
	const evidence = { get: getEvidence };
	const adapt = AdaptAfterMissedSessions(
		repo,
		evidence,
		workouts,
		fixedClock(Date.parse('2026-01-08T10:00:00Z')),
		bus
	);
	vi.spyOn(repo, 'saveAdapted');
	const request = { planId: generated.value.id, missedSessionIds: [missed.id] };
	const first = await adapt(request);
	expect(first.ok).toBe(true);
	if (!first.ok) return;
	expect(first.value.planRevision).toBe(2);
	expect(first.value.audit.explanation).toContain('missed-session-no-make-up');
	expect(first.value.audit.explanation).toContain('guardrail-soreness-unavailable');
	expect(getEvidence).toHaveBeenCalledWith(
		Date.parse('2025-12-25T00:00:00Z'),
		Date.parse('2026-01-08T10:00:00Z')
	);
	expect(emit).toHaveBeenCalledOnce();
	const adaptedPlan = await repo.get(generated.value.id);
	if (!adaptedPlan.ok || !adaptedPlan.value) throw Error('Expected the adapted plan to be saved.');
	expect(
		await repo.saveAdapted(adaptedPlan.value, first.value.audit, first.value.audit.fromRevision)
	).toEqual(ok(false));

	const second = await adapt(request);
	expect(second).toEqual(first);
	expect(emit).toHaveBeenCalledOnce();
	const saved = await repo.get(generated.value.id);
	expect(saved.ok && saved.value?.revision).toBe(2);
	expect(
		saved.ok &&
			saved.value?.weeks
				.flatMap((week) => week.sessions)
				.find((session) => session.id === missed.id)?.status
	).toBe('missed');
	const audit = await repo.listAudit(generated.value.id);
	expect(audit.ok && audit.value.filter((entry) => entry.kind === 'plan-adapted')).toHaveLength(1);
});

it('surfaces missing plan and repository write failures without emitting success', async () => {
	const repo = new MemoryPlanRepository();
	const bus = new EventBus();
	const emitted = vi.fn();
	bus.on('PlanAdapted', emitted);
	const adapt = AdaptAfterMissedSessions(
		repo,
		memoryAdaptationEvidenceReader(emptyEvidence),
		workouts,
		fixedClock(Date.parse('2026-01-08T10:00:00Z')),
		bus
	);
	expect(await adapt({ planId: 'missing', missedSessionIds: [] })).toEqual({
		ok: false,
		error: 'Plan missing was not found.'
	});

	const generated = await GeneratePlan(
		repo,
		workouts,
		fixedClock(Date.parse('2026-01-01T10:00:00Z')),
		new EventBus()
	)(input);
	if (!generated.ok) throw Error(generated.error);
	vi.spyOn(repo, 'saveAdapted').mockResolvedValue(err('quota'));
	expect(
		await adapt({
			planId: generated.value.id,
			missedSessionIds: []
		})
	).toMatchObject({ ok: false, error: 'Cannot save adapted plan and audit: quota' });
	expect(emitted).not.toHaveBeenCalled();
});

it('rechecks after new athlete evidence with its own audit ID and the guardrails it unlocked', async () => {
	const repo = new MemoryPlanRepository();
	const generated = await GeneratePlan(
		repo,
		workouts,
		fixedClock(Date.parse('2026-01-01T10:00:00Z')),
		new EventBus()
	)(input);
	if (!generated.ok) throw Error(generated.error);
	const hard = generated.value.weeks
		.flatMap((week) => week.sessions)
		.find((session) => session.intensity === 'hard' && session.date > '2026-01-01');
	if (!hard) throw Error('Expected a hard session in the generated plan.');
	const at = Date.parse(`${hard.date}T07:00:00Z`);
	const evidence: AdaptationEvidence = {
		...emptyEvidence,
		wellness: [{ at: at - 1000, sleep: 3, fatigue: 3, stress: 3, soreness: 6 }],
		wellnessComplete: true
	};
	const adapt = AdaptAfterMissedSessions(
		repo,
		memoryAdaptationEvidenceReader(evidence),
		workouts,
		fixedClock(at),
		new EventBus()
	);
	const trigger = {
		evidenceId: 'wellness:day',
		explanation: 'Coach checked the plan after the wellness check-in.'
	};
	expect(await adapt({ planId: 'plan', missedSessionIds: [hard.id] }, trigger)).toEqual(
		err('Automatic adaptation cannot confirm missed sessions.')
	);
	expect(
		await adapt({ planId: 'plan', missedSessionIds: [] }, { ...trigger, explanation: ' ' })
	).toEqual(err('Automatic evidence checks need an ID and explanation.'));
	const result = await adapt({ planId: 'plan', missedSessionIds: [] }, trigger);
	if (!result.ok) throw Error(result.error);
	expect(result.value.audit.id).toBe('plan:adaptation:evidence:wellness%3Aday');
	expect(result.value.audit.appliedRules[0]).toEqual({
		id: 'automatic-evidence-check',
		explanation:
			'Coach checked the plan after the wellness check-in. No missed sessions were confirmed.'
	});
	expect(result.value.audit.explanation).toContain('guardrail-soreness:');
	expect(result.value.audit.explanation).not.toContain('guardrail-soreness-unavailable');
	expect(result.value.audit.changedSessionIds).toContain(hard.id);
});
