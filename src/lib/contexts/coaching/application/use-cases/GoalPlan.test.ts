// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it, vi } from 'vitest';
import { err, fixedClock, ok } from '$lib/shared-kernel/types';
import { EventBus } from '$lib/shared-kernel/events';
import type { GoalAvailableDay, GoalRequirements } from '../../domain/goal-model';
import type {
	GoalHistoryEntry,
	GoalHistoryReader,
	GoalWorkoutReference
} from '../../domain/goal-ports';
import { MemoryGoalHistoryReader, MemoryGoalWorkoutCatalog } from '../../domain/goal-memory';
import { MemoryPlanRepository } from '../../domain/memory';
import { GRAN_FONDO_TEMPLATE } from '../../domain/services/goal-templates';
import { generateGoalPlan, type GoalPlanInput } from '../../domain/services/goal-season-planner';
import { AssessGoal, GenerateGoalPlan, PreviewGoalPlan } from './GoalPlan';

const UTC = 'UTC';
// 2026-12-21T12:00:00Z, a Monday.
const NOW = Date.UTC(2026, 11, 21, 12, 0, 0);
const clock = fixedClock(NOW);

const goal: GoalRequirements = {
	sport: 'ride'
};

const days: readonly GoalAvailableDay[] = [
	{ weekday: 2, sport: 'ride' },
	{ weekday: 4, sport: 'ride' },
	{ weekday: 6, sport: 'ride' }
];

const rideHistory: readonly GoalHistoryEntry[] = [
	{
		sport: 'ride',
		loadMethod: 'powerTSS',
		activeWeeks: 6,
		weeklyMinutes: 180,
		weeklyTss: 100,
		longestSessionMinutes: 150,
		intensityMinutes: 20
	}
];

const workouts: readonly GoalWorkoutReference[] = [
	{ id: 'easy-60', sport: 'ride', minutes: 60, intensity: 'easy', estimatedTss: 40 },
	{ id: 'easy-90', sport: 'ride', minutes: 90, intensity: 'easy', estimatedTss: 60 },
	{ id: 'endurance-120', sport: 'ride', minutes: 120, intensity: 'easy', estimatedTss: 80 },
	{ id: 'long-180', sport: 'ride', minutes: 180, intensity: 'easy', estimatedTss: 120 },
	{ id: 'tempo-60', sport: 'ride', minutes: 60, intensity: 'hard', estimatedTss: 70 },
	{ id: 'tempo-90', sport: 'ride', minutes: 90, intensity: 'hard', estimatedTss: 100 },
	{ id: 'recovery-30', sport: 'ride', minutes: 30, intensity: 'easy', estimatedTss: 15 }
];

const input = {
	id: 'plan-1',
	goalName: 'Gran Fondo Sportive',
	goal,
	startDate: '2026-12-21',
	goalDate: '2027-03-15',
	timeZone: UTC,
	days,
	template: GRAN_FONDO_TEMPLATE
};

function deps(history: GoalHistoryReader, catalog = new MemoryGoalWorkoutCatalog(workouts)) {
	const plans = new MemoryPlanRepository();
	const bus = new EventBus();
	return {
		plans,
		bus,
		generate: GenerateGoalPlan({ history, catalog, plans, clock, bus }),
		preview: PreviewGoalPlan({ history, catalog, clock }),
		assess: AssessGoal({ history, clock })
	};
}

describe('GenerateGoalPlan', () => {
	it('saves the plan with its sessions in weeks and a matching audit', async () => {
		const { plans, generate } = deps(new MemoryGoalHistoryReader(rideHistory));
		const created = await generate(input);
		expect(created).toEqual(ok('plan-1'));

		const saved = await plans.get('plan-1');
		expect(saved.ok).toBe(true);
		if (!saved.ok || !saved.value) throw new Error('plan was not saved');
		const plan = saved.value;
		expect(plan.planningMode).toBe('goal-directed');
		expect(plan.timeZone).toBe(UTC);
		expect(plan.goalRequirements).toEqual(goal);
		expect(plan.weeks.length).toBeGreaterThan(0);
		const sessions = plan.weeks.flatMap((week) => week.sessions);
		expect(sessions.length).toBeGreaterThan(0);
		for (const session of sessions) {
			expect(session.status).toBe('planned');
			expect(session.sport).toBe('ride');
		}

		const audit = await plans.listAudit('plan-1');
		expect(audit.ok).toBe(true);
		if (!audit.ok) throw new Error('audit was not saved');
		expect(audit.value).toHaveLength(1);
		const entry = audit.value[0]!;
		expect(entry.kind).toBe('plan-generated');
		expect(entry.planId).toBe('plan-1');
	});

	it('saves evidence from the goal sport only, missing when absent', async () => {
		const runOnly: readonly GoalHistoryEntry[] = [
			{
				sport: 'run',
				loadMethod: 'rTSS',
				activeWeeks: 4,
				weeklyMinutes: 90,
				weeklyTss: 60,
				longestSessionMinutes: 60,
				intensityMinutes: 10
			}
		];
		const { plans, generate } = deps(new MemoryGoalHistoryReader(runOnly));
		const created = await generate(input);
		expect(created.ok).toBe(true);
		const saved = await plans.get('plan-1');
		expect(saved.ok).toBe(true);
		if (!saved.ok || !saved.value) throw new Error('plan was not saved');
		const plan = saved.value;
		expect(plan.evidence.sport).toBe('ride');
		expect(plan.evidence.sufficiency).toBe('missing');
		expect(plan.evidence.recentWeeklyMinutes).toBeNull();
		expect(plan.evidence.loadMethod).toBeUndefined();
	});

	it('stamps the goal sport history method on the evidence when present', async () => {
		const { plans, generate } = deps(new MemoryGoalHistoryReader(rideHistory));
		await generate(input);
		const saved = await plans.get('plan-1');
		expect(saved.ok).toBe(true);
		if (!saved.ok || !saved.value) throw new Error('plan was not saved');
		const plan = saved.value;
		expect(plan.evidence.loadMethod).toBe('powerTSS');
		expect(plan.evidence.sufficiency).toBe('limited');
		expect(plan.evidence.recentWeeklyMinutes).toBe(180);
	});

	it('emits PlanGenerated after the atomic save with the saved revision and audit', async () => {
		const { plans, bus, generate } = deps(new MemoryGoalHistoryReader(rideHistory));
		const emitted: { id: string; revision: number; auditId: string }[] = [];
		bus.on('PlanGenerated', (event) => emitted.push(event));
		const created = await generate(input);
		expect(created).toEqual(ok('plan-1'));
		expect(emitted).toHaveLength(1);
		const audit = await plans.listAudit('plan-1');
		expect(audit.ok).toBe(true);
		if (!audit.ok) throw new Error('audit was not saved');
		expect(emitted[0]).toEqual({
			id: 'plan-1',
			revision: 1,
			auditId: audit.value[0]!.id
		});
	});

	it('emits nothing when the atomic save fails', async () => {
		const { plans, bus, generate } = deps(new MemoryGoalHistoryReader(rideHistory));
		vi.spyOn(plans, 'saveGenerated').mockResolvedValue(err('quota'));
		const emitted = vi.fn();
		bus.on('PlanGenerated', emitted);
		const created = await generate(input);
		expect(created.ok).toBe(false);
		if (!created.ok) expect(created.error).toContain('quota');
		expect(emitted).not.toHaveBeenCalled();
	});

	it('records the AI audit source on the generation audit when supplied', async () => {
		const { plans, generate } = deps(new MemoryGoalHistoryReader(rideHistory));
		const source = { kind: 'ai' as const, model: 'mistral-small-latest', toolCallId: 'call-1' };
		const created = await generate({ ...input, source });
		expect(created).toEqual(ok('plan-1'));
		const audit = await plans.listAudit('plan-1');
		expect(audit.ok).toBe(true);
		if (!audit.ok) throw new Error('audit was not saved');
		const entry = audit.value[0]!;
		expect(entry.kind).toBe('plan-generated');
		if (entry.kind !== 'plan-generated') throw new Error('expected a plan-generated audit');
		expect(entry.source).toEqual(source);
	});

	it('refuses to overwrite an existing plan ID', async () => {
		const { plans, generate } = deps(new MemoryGoalHistoryReader(rideHistory));
		expect((await generate(input)).ok).toBe(true);
		const again = await generate(input);
		expect(again.ok).toBe(false);
		if (!again.ok) expect(again.error).toContain('already exists');
		// The first save is untouched: one plan, one audit, revision 1.
		const audit = await plans.listAudit('plan-1');
		expect(audit.ok).toBe(true);
		if (!audit.ok) throw new Error('audit was not saved');
		expect(audit.value).toHaveLength(1);
		const saved = await plans.get('plan-1');
		expect(saved.ok).toBe(true);
		if (!saved.ok || !saved.value) throw new Error('plan was not saved');
		expect(saved.value.revision).toBe(1);
	});

	it('saves nothing when the history read fails', async () => {
		const failing: GoalHistoryReader = {
			get: () => Promise.resolve(err('storage unavailable'))
		};
		const { plans, generate } = deps(failing);
		const created = await generate(input);
		expect(created.ok).toBe(false);
		if (!created.ok) expect(created.error).toContain('storage unavailable');
		const latest = await plans.getLatest();
		expect(latest.ok).toBe(true);
		if (!latest.ok) throw new Error('latest read failed');
		expect(latest.value).toBeNull();
	});

	it('saves nothing when the catalog read fails', async () => {
		const failingCatalog = {
			list: () => Promise.resolve(err('catalog unavailable'))
		};
		const plans = new MemoryPlanRepository();
		const generate = GenerateGoalPlan({
			history: new MemoryGoalHistoryReader(rideHistory),
			catalog: failingCatalog,
			plans,
			clock,
			bus: new EventBus()
		});
		const created = await generate(input);
		expect(created.ok).toBe(false);
		const latest = await plans.getLatest();
		expect(latest.ok).toBe(true);
		if (!latest.ok) throw new Error('latest read failed');
		expect(latest.value).toBeNull();
	});

	it('runs the planner through the injected runner and audits its rules', async () => {
		const plans = new MemoryPlanRepository();
		const seen: GoalPlanInput[] = [];
		const generate = GenerateGoalPlan({
			history: new MemoryGoalHistoryReader(rideHistory),
			catalog: new MemoryGoalWorkoutCatalog(workouts),
			plans,
			clock,
			bus: new EventBus(),
			runPlan: (planInput) => {
				seen.push(planInput);
				const result = generateGoalPlan(planInput);
				if (!result.ok) return result;
				return {
					ok: true as const,
					value: {
						...result.value,
						appliedRules: [
							...result.value.appliedRules,
							{
								id: 'goal-planner-worker-fallback',
								explanation: 'The planning worker failed; the synchronous planner ran instead.'
							}
						]
					}
				};
			}
		});
		const created = await generate(input);
		expect(created).toEqual(ok('plan-1'));
		expect(seen).toHaveLength(1);
		expect(seen[0]!.startDay).toBe(input.startDate);
		expect(seen[0]!.goalDay).toBe(input.goalDate);

		const saved = await plans.get('plan-1');
		expect(saved.ok).toBe(true);
		if (!saved.ok || !saved.value) throw new Error('plan was not saved');
		expect(
			saved.value.appliedRules.some((rule) => rule.id === 'goal-planner-worker-fallback')
		).toBe(true);

		const audit = await plans.listAudit('plan-1');
		expect(audit.ok).toBe(true);
		if (!audit.ok) throw new Error('audit was not saved');
		expect(
			audit.value[0]!.appliedRules.some((rule) => rule.id === 'goal-planner-worker-fallback')
		).toBe(true);
	});

	it('saves the same plan whether the runner is injected or synchronous', async () => {
		const first = new MemoryPlanRepository();
		const syncGenerate = GenerateGoalPlan({
			history: new MemoryGoalHistoryReader(rideHistory),
			catalog: new MemoryGoalWorkoutCatalog(workouts),
			plans: first,
			clock,
			bus: new EventBus()
		});
		expect((await syncGenerate(input)).ok).toBe(true);

		const second = new MemoryPlanRepository();
		const injectedGenerate = GenerateGoalPlan({
			history: new MemoryGoalHistoryReader(rideHistory),
			catalog: new MemoryGoalWorkoutCatalog(workouts),
			plans: second,
			clock,
			bus: new EventBus(),
			runPlan: (planInput) => generateGoalPlan(planInput)
		});
		expect((await injectedGenerate(input)).ok).toBe(true);

		const a = await first.get('plan-1');
		const b = await second.get('plan-1');
		expect(a.ok && b.ok).toBe(true);
		if (!a.ok || !b.ok || !a.value || !b.value) throw new Error('plans were not saved');
		expect(b.value).toEqual(a.value);
	});
});

describe('PreviewGoalPlan', () => {
	it('previews assessment and sessions without saving anything', async () => {
		const { plans, preview } = deps(new MemoryGoalHistoryReader(rideHistory));
		const result = await preview({
			goal,
			template: GRAN_FONDO_TEMPLATE,
			startDay: input.startDate,
			goalDay: input.goalDate,
			timeZone: UTC,
			days
		});
		expect(result.ok).toBe(true);
		if (result.ok) {
			expect(result.value.assessment.required.weeklyMinutes).toBe(540);
			expect(result.value.sessions.length).toBeGreaterThan(0);
		}
		const latest = await plans.getLatest();
		expect(latest.ok).toBe(true);
		if (!latest.ok) throw new Error('latest read failed');
		expect(latest.value).toBeNull();
	});

	it('previews the very weeks generation then saves, across the clock change', async () => {
		const { plans, preview, generate } = deps(new MemoryGoalHistoryReader(rideHistory));
		const local = { ...input, goalDate: '2027-04-18', timeZone: 'Europe/Brussels' };
		const previewed = await preview({
			goal,
			template: GRAN_FONDO_TEMPLATE,
			startDay: local.startDate,
			goalDay: local.goalDate,
			timeZone: local.timeZone,
			days
		});
		expect(await generate(local)).toEqual(ok('plan-1'));
		const saved = await plans.get('plan-1');
		if (!previewed.ok || !saved.ok || !saved.value) throw Error('expected a preview and a plan');
		const { weeks, sessions, emptySlots } = previewed.value;
		expect(weeks.map((week) => [week.startDate, week.phase, week.scheduledMinutes])).toEqual(
			saved.value.weeks.map((week) => [week.startDate, week.phase, week.scheduledMinutes])
		);
		expect(weeks.flatMap((week) => week.planned)).toHaveLength(sessions.length);
		expect(weeks.reduce((sum, week) => sum + week.emptyDays, 0)).toBe(emptySlots.length);
		// Only the chosen weekdays train, also in the week the clocks change (2027-03-28).
		expect(new Set(weeks.flatMap((week) => week.planned.map((day) => day.weekday)))).toEqual(
			new Set([2, 4, 6])
		);
	});
});

describe('AssessGoal', () => {
	it('assesses the goal against the 56-day history', async () => {
		const { assess } = deps(new MemoryGoalHistoryReader(rideHistory));
		const result = await assess({
			goal,
			template: GRAN_FONDO_TEMPLATE,
			startDay: input.startDate,
			goalDay: input.goalDate,
			timeZone: UTC,
			days
		});
		expect(result.ok).toBe(true);
		if (result.ok) {
			expect(result.value.required.weeklyMinutes).toBe(540);
			expect(result.value.demonstrated.weeklyMinutes).toBe(180);
			expect(result.value.confidence).toBe('medium');
		}
	});
});
