// SPDX-License-Identifier: Apache-2.0
import { expect, it, vi } from 'vitest';
import { EventBus } from '$lib/shared-kernel/events';
import { err, fixedClock } from '$lib/shared-kernel/types';
import { MemoryPlanRepository, memoryWorkoutCatalog } from '../../domain/memory';
import type { Plan, PlanGeneratedAuditEntry } from '../../domain/model';
import { GeneratePlan } from './GeneratePlan';
import { GetTodaysSession } from './GetTodaysSession';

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
		asOf: null,
		sufficiency: 'missing' as const,
		ftpWatts: null,
		recentWeeklyMinutes: null,
		recentWeeklyTss: null,
		longestSessionMinutes: null
	}
};
const catalog = memoryWorkoutCatalog([
	{ id: 'endurance', minutes: 30, intensity: 'easy' as const, estimatedTss: null }
]);
const planClock = fixedClock(Date.parse('2026-01-01T10:00:00Z'));
const todayClock = fixedClock(Date.parse('2026-01-01T23:30:00Z'));

async function seedPlan(repo: MemoryPlanRepository): Promise<Plan> {
	const result = await GeneratePlan(repo, catalog, planClock, new EventBus())(input);
	if (!result.ok) throw Error(result.error);
	return result.value;
}

it('returns today’s planned session with conservative explanation and persists it before emitting', async () => {
	const repo = new MemoryPlanRepository();
	const plan = await seedPlan(repo);
	const bus = new EventBus();
	const emitted = vi.fn();
	let decisionRecorded = false;
	const recordDecision = repo.recordDecision.bind(repo);
	vi.spyOn(repo, 'recordDecision').mockImplementation(async (audit) => {
		const result = await recordDecision(audit);
		decisionRecorded = result.ok;
		return result;
	});
	bus.on('CoachDecisionMade', (event) => {
		emitted(event);
		expect(decisionRecorded).toBe(true);
	});

	const result = await GetTodaysSession(repo, todayClock, bus)(plan.id);
	expect(result.ok).toBe(true);
	if (!result.ok) return;
	expect(result.value.date).toBe('2026-01-01');
	expect(result.value.session?.intensity).toBe('easy');
	expect(result.value.confidence).toBe('low');
	expect(result.value.explanation).toContain('missing-or-limited-evidence');
	expect(result.value.explanation).toContain('planned-session');
	expect(emitted).toHaveBeenCalledExactlyOnceWith({
		id: result.value.id,
		planId: plan.id,
		revision: plan.revision,
		date: '2026-01-01',
		auditId: result.value.id
	});
	expect(decisionRecorded).toBe(true);
	const audit = await repo.listAudit(plan.id);
	expect(audit.ok && audit.value.some((entry) => entry.id === result.value.id)).toBe(true);
});

it('returns an explained rest day and records one decision for repeated reads on the same day', async () => {
	const repo = new MemoryPlanRepository();
	const plan = await seedPlan(repo);
	const bus = new EventBus();
	const emitted = vi.fn();
	bus.on('CoachDecisionMade', emitted);
	const tomorrow = fixedClock(Date.parse('2026-01-02T10:00:00Z'));
	const getToday = GetTodaysSession(repo, tomorrow, bus);

	const first = await getToday(plan.id);
	const second = await getToday(plan.id);
	expect(first).toEqual(second);
	expect(first.ok && first.value.session).toBeNull();
	expect(first.ok && first.value.explanation).toContain('no-session-planned');
	expect(emitted).toHaveBeenCalledOnce();
	const audit = await repo.listAudit(plan.id);
	expect(
		audit.ok && audit.value.filter((entry) => entry.kind === 'coach-decision-made')
	).toHaveLength(1);
});

it('withholds a hard session when recent evidence or FTP is not supported', async () => {
	const repo = new MemoryPlanRepository();
	const base = await seedPlan(repo);
	const plan: Plan = {
		...base,
		weeks: base.weeks.map((week) => ({
			...week,
			sessions: week.sessions.map((session) =>
				session.date === '2026-01-01' ? { ...session, intensity: 'hard' as const } : session
			)
		}))
	};
	const generatedAudit: PlanGeneratedAuditEntry = {
		id: 'plan:generated:1',
		planId: plan.id,
		at: plan.generatedAt,
		kind: 'plan-generated',
		explanation: 'Seed plan',
		confidence: plan.confidence,
		appliedRules: []
	};
	const hardPlanRepo = new MemoryPlanRepository();
	expect((await hardPlanRepo.saveGenerated(plan, generatedAudit)).ok).toBe(true);

	const result = await GetTodaysSession(hardPlanRepo, todayClock, new EventBus())(plan.id);
	expect(result.ok).toBe(true);
	if (!result.ok) return;
	expect(result.value.session).toBeNull();
	expect(result.value.appliedRules.map((rule) => rule.id)).toContain('conservative-session');
	expect(result.value.explanation).toContain('no replacement workout was invented');
});

it('treats evidence that has gone stale since plan generation as unsupported', async () => {
	const supportedInput = {
		...input,
		evidence: {
			asOf: '2026-01-01',
			sufficiency: 'supported' as const,
			ftpWatts: 200,
			recentWeeklyMinutes: 300,
			recentWeeklyTss: 200,
			longestSessionMinutes: 90
		}
	};
	const supportedCatalog = memoryWorkoutCatalog([
		{ id: 'endurance', minutes: 30, intensity: 'easy' as const, estimatedTss: 40 }
	]);
	const sourceRepo = new MemoryPlanRepository();
	const generated = await GeneratePlan(
		sourceRepo,
		supportedCatalog,
		planClock,
		new EventBus()
	)(supportedInput);
	if (!generated.ok) throw Error(generated.error);
	const laterSession = generated.value.weeks
		.flatMap((week) => week.sessions)
		.find((session) => session.date > '2026-01-08');
	expect(laterSession).toBeDefined();
	if (!laterSession) return;
	const plan: Plan = {
		...generated.value,
		weeks: generated.value.weeks.map((week) => ({
			...week,
			sessions: week.sessions.map((session) =>
				session.id === laterSession.id ? { ...session, intensity: 'hard' as const } : session
			)
		}))
	};
	const repo = new MemoryPlanRepository();
	const audit: PlanGeneratedAuditEntry = {
		id: `${plan.id}:generated:1`,
		planId: plan.id,
		at: plan.generatedAt,
		kind: 'plan-generated',
		explanation: 'Seed plan',
		confidence: plan.confidence,
		appliedRules: []
	};
	expect((await repo.saveGenerated(plan, audit)).ok).toBe(true);

	const result = await GetTodaysSession(
		repo,
		fixedClock(Date.parse(`${laterSession.date}T10:00:00Z`)),
		new EventBus()
	)(plan.id);
	expect(result.ok).toBe(true);
	if (!result.ok) return;
	expect(result.value.session).toBeNull();
	expect(result.value.confidence).toBe('low');
	expect(result.value.explanation).toContain('evidence is missing, stale or insufficient');
});

it('decides on the plan local day when the plan dateFrame is local', async () => {
	const repo = new MemoryPlanRepository();
	const base = await seedPlan(repo);
	// A goal plan stores the athlete's local days. In Pacific/Auckland (UTC+13),
	// 2026-01-05T20:00:00Z is already the local day 2026-01-06, which carries a
	// planned session; the UTC day 2026-01-05 carries none.
	const todaysSession = base.weeks
		.flatMap((week) => week.sessions)
		.find((session) => session.date === '2026-01-06');
	expect(todaysSession).toBeDefined();
	if (!todaysSession) return;
	const plan: Plan = {
		...base,
		planningMode: 'goal-directed',
		dateFrame: 'local',
		timeZone: 'Pacific/Auckland',
		weeks: base.weeks.map((week) => ({
			...week,
			sessions: week.sessions.map((session) =>
				session.id === todaysSession.id ? { ...session, intensity: 'easy' as const } : session
			)
		}))
	};
	const generatedAudit: PlanGeneratedAuditEntry = {
		id: 'plan:generated:local',
		planId: plan.id,
		at: plan.generatedAt,
		kind: 'plan-generated',
		explanation: 'Seed plan',
		confidence: plan.confidence,
		appliedRules: []
	};
	const localRepo = new MemoryPlanRepository();
	expect((await localRepo.saveGenerated(plan, generatedAudit)).ok).toBe(true);

	const result = await GetTodaysSession(
		localRepo,
		fixedClock(Date.parse('2026-01-05T20:00:00Z')),
		new EventBus()
	)(plan.id);
	expect(result.ok).toBe(true);
	if (!result.ok) return;
	expect(result.value.date).toBe('2026-01-06');
	expect(result.value.session?.id).toBe(todaysSession.id);
});

it('surfaces missing plans, invalid clocks and repository failures without a false event', async () => {
	const repo = new MemoryPlanRepository();
	const bus = new EventBus();
	const emitted = vi.fn();
	bus.on('CoachDecisionMade', emitted);
	expect(await GetTodaysSession(repo, todayClock, bus)('missing')).toEqual({
		ok: false,
		error: 'Plan missing was not found.'
	});

	await seedPlan(repo);
	expect((await GetTodaysSession(repo, fixedClock(Number.NaN), bus)('plan')).ok).toBe(false);
	vi.spyOn(repo, 'recordDecision').mockResolvedValue(err('quota'));
	expect(await GetTodaysSession(repo, todayClock, bus)('plan')).toEqual({
		ok: false,
		error: 'Cannot record coach decision: quota'
	});
	expect(emitted).not.toHaveBeenCalled();
});
