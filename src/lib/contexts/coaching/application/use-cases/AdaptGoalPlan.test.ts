// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it, vi } from 'vitest';
import { EventBus } from '$lib/shared-kernel/events';
import { fixedClock, ok } from '$lib/shared-kernel/types';
import type { GeneratePlanInput } from '../../domain/model';
import type { GoalHistoryEntry, GoalWorkoutReference } from '../../domain/goal-ports';
import type { GoalRequirements } from '../../domain/goal-model';
import {
	MemoryPlanRepository,
	memoryWorkoutCatalog
} from '../../domain/memory';
import { MemoryGoalHistoryReader, MemoryGoalWorkoutCatalog } from '../../domain/goal-memory';
import { GRAN_FONDO_TEMPLATE } from '../../domain/services/goal-templates';
import { AdaptGoalPlan } from './AdaptGoalPlan';
import { GenerateGoalPlan } from './GoalPlan';
import { GeneratePlan } from './GeneratePlan';

const UTC = 'UTC';
const genClock = fixedClock(Date.parse('2026-12-21T12:00:00Z'));
const adaptClock = fixedClock(Date.parse('2027-01-04T12:00:00Z'));

const goal: GoalRequirements = {
	sport: 'ride',
	targetElevationM: 1500,
	surface: 'road',
	terrain: 'rolling'
};
const days = [
	{ weekday: 2, sport: 'ride' },
	{ weekday: 4, sport: 'ride' },
	{ weekday: 6, sport: 'ride' }
];

const history = (weeklyMinutes: number): readonly GoalHistoryEntry[] => [
	{
		sport: 'ride',
		loadMethod: 'powerTSS',
		activeWeeks: 6,
		weeklyMinutes,
		weeklyTss: 100,
		longestSessionMinutes: 150,
		goalSpecificMinutes: null,
		elevationM: 800,
		intensityMinutes: 20
	}
];

const workouts: readonly GoalWorkoutReference[] = [
	{ id: 'easy-60', sport: 'ride', minutes: 60, intensity: 'easy', estimatedTss: 40, surface: 'road', terrain: 'flat', elevationM: 100 },
	{ id: 'easy-90', sport: 'ride', minutes: 90, intensity: 'easy', estimatedTss: 60, surface: 'road', terrain: 'rolling', elevationM: 500 },
	{ id: 'endurance-120', sport: 'ride', minutes: 120, intensity: 'easy', estimatedTss: 80, surface: 'road', terrain: 'rolling', elevationM: 800 },
	{ id: 'long-180', sport: 'ride', minutes: 180, intensity: 'easy', estimatedTss: 120, surface: 'road', terrain: 'mountain', elevationM: 1500 },
	{ id: 'tempo-60', sport: 'ride', minutes: 60, intensity: 'hard', estimatedTss: 70, surface: 'road', terrain: 'rolling', elevationM: 300 },
	{ id: 'tempo-90', sport: 'ride', minutes: 90, intensity: 'hard', estimatedTss: 100, surface: 'road', terrain: 'rolling', elevationM: 500 },
	{ id: 'recovery-30', sport: 'ride', minutes: 30, intensity: 'easy', estimatedTss: 15, surface: 'road', terrain: 'flat', elevationM: 50 }
];

async function seedGoalPlan(repo: MemoryPlanRepository) {
	const generate = GenerateGoalPlan({
		history: new MemoryGoalHistoryReader(history(180)),
		catalog: new MemoryGoalWorkoutCatalog(workouts),
		plans: repo,
		clock: genClock
	});
	const created = await generate({
		id: 'plan-1',
		goalName: 'Gran Fondo Sportive',
		goal,
		startDate: '2026-12-21',
		goalDate: '2027-01-18',
		timeZone: UTC,
		days,
		template: GRAN_FONDO_TEMPLATE
	});
	if (!created.ok) throw Error(created.error);
	const saved = await repo.get('plan-1');
	if (!saved.ok || !saved.value) throw Error('goal plan was not saved');
	return saved.value;
}

function adaptDeps(repo: MemoryPlanRepository, bus: EventBus, weeklyMinutes: number) {
	return AdaptGoalPlan({
		repo,
		history: new MemoryGoalHistoryReader(history(weeklyMinutes)),
		catalog: new MemoryGoalWorkoutCatalog(workouts),
		clock: adaptClock,
		bus
	});
}

describe('AdaptGoalPlan', () => {
	it('replans future weeks from updated history and preserves past sessions', async () => {
		const repo = new MemoryPlanRepository();
		const plan = await seedGoalPlan(repo);
		const before = plan.weeks.flatMap((week) => week.sessions);
		const bus = new EventBus();
		const emitted = vi.fn();
		bus.on('PlanAdapted', emitted);
		const adapt = adaptDeps(repo, bus, 60);
		const result = await adapt({ planId: plan.id }, { id: 'adapt-1', explanation: 'History dropped.' });
		expect(result.ok).toBe(true);
		if (!result.ok || !result.value) throw Error('adaptation did not run');
		expect(result.value.planRevision).toBe(plan.revision + 1);
		expect(emitted).toHaveBeenCalledWith({
			id: 'adapt-1',
			planId: plan.id,
			revision: plan.revision + 1,
			auditId: 'adapt-1'
		});

		const saved = await repo.get(plan.id);
		expect(saved.ok).toBe(true);
		if (!saved.ok || !saved.value) throw Error('plan missing');
		expect(saved.value.revision).toBe(plan.revision + 1);
		const after = saved.value.weeks.flatMap((week) => week.sessions);
		for (const past of before.filter((session) => session.date < '2027-01-04')) {
			const kept = after.find((session) => session.id === past.id);
			expect(kept, `past session ${past.id}`).toBeDefined();
			expect(kept?.status).toBe(past.status);
			expect(kept?.minutes).toBe(past.minutes);
		}
		const audit = await repo.listAudit(plan.id);
		expect(audit.ok).toBe(true);
		if (!audit.ok) return;
		const entry = audit.value.find((item) => item.kind === 'plan-adapted' && item.id === 'adapt-1');
		expect(entry).toBeDefined();
		expect(entry?.kind === 'plan-adapted' && entry.fromRevision).toBe(plan.revision);
	});

	it('is idempotent per audit id and writes nothing when the prescription is unchanged', async () => {
		const repo = new MemoryPlanRepository();
		const plan = await seedGoalPlan(repo);
		const bus = new EventBus();
		const adapt = adaptDeps(repo, bus, 60);
		const first = await adapt({ planId: plan.id }, { id: 'adapt-1', explanation: 'History dropped.' });
		expect(first.ok).toBe(true);
		const replay = await adapt({ planId: plan.id }, { id: 'adapt-1', explanation: 'History dropped.' });
		expect(replay.ok).toBe(true);
		if (replay.ok && replay.value) expect(replay.value.planRevision).toBe(plan.revision + 1);

		const unchanged = await adapt({ planId: plan.id }, { id: 'adapt-2', explanation: 'Same history.' });
		expect(unchanged).toEqual(ok(null));
		const saved = await repo.get(plan.id);
		expect(saved.ok).toBe(true);
		if (saved.ok && saved.value) expect(saved.value.revision).toBe(plan.revision + 1);
	});

	it('rejects legacy plans and unknown templates', async () => {
		const repo = new MemoryPlanRepository();
		const legacyInput: GeneratePlanInput = {
			id: 'legacy',
			startDate: '2026-12-21',
			goal: { id: 'goal', name: 'Fondo', date: '2027-03-01', priority: 'A' },
			availability: [{ weekday: 2, minutes: 60 }],
			periodization: 'linear',
			evidence: {
				asOf: null,
				sufficiency: 'missing',
				ftpWatts: null,
				recentWeeklyMinutes: null,
				recentWeeklyTss: null,
				longestSessionMinutes: null
			}
		};
		const generated = await GeneratePlan(
			repo,
			memoryWorkoutCatalog([{ id: 'endurance', minutes: 30, intensity: 'easy', estimatedTss: null }]),
			genClock,
			new EventBus()
		)(legacyInput);
		if (!generated.ok) throw Error(generated.error);
		const adapt = adaptDeps(repo, new EventBus(), 60);
		const legacyResult = await adapt({ planId: 'legacy' }, { id: 'adapt-legacy', explanation: 'No.' });
		expect(legacyResult.ok).toBe(false);
		if (!legacyResult.ok) expect(legacyResult.error).toContain('not goal-directed');

		const plan = await seedGoalPlan(repo);
		const unknown = { ...plan, id: 'plan-unknown', goalTemplateId: 'unknown-template' };
		const audit = await repo.listAudit(plan.id);
		const generatedAudit = audit.ok
			? audit.value.find((entry) => entry.kind === 'plan-generated')
			: undefined;
		if (!generatedAudit || generatedAudit.kind !== 'plan-generated') throw Error('audit missing');
		await repo.saveGenerated(unknown, { ...generatedAudit, id: 'generated-unknown', planId: unknown.id });
		const unknownResult = await adapt({ planId: unknown.id }, { id: 'adapt-unknown', explanation: 'No.' });
		expect(unknownResult.ok).toBe(false);
		if (!unknownResult.ok) expect(unknownResult.error).toContain('goal-template-unavailable');
	});
});
