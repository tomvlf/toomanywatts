// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import type {
	GoalAvailableDay,
	GoalRequirements,
	GenerateGoalPlanInput
} from '../../domain/goal-model';
import type { GoalHistoryEntry, GoalWorkoutReference } from '../../domain/goal-ports';
import type { PlanningEvidence } from '../../domain/model';
import { generateGoalPlan } from '../../domain/services/goal-season-planner';
import {
	assessGoal,
	demonstratedFromHistory,
	requiredFromTemplate
} from '../../domain/services/goal-assessment';
import { projectCapacity } from '../../domain/services/goal-trajectory';
import { GRAN_FONDO_TEMPLATE } from '../../domain/services/goal-templates';
import { phaseOnDate, phaseOnWeek, type PhaseSeason } from '../../domain/services/phase-policy';
import { buildGoalPlanRecord, goalEvidence } from './goal-plan-record';

const UTC = 'UTC';
const GENERATED_AT = Date.UTC(2026, 11, 21, 12, 0, 0);

const goal: GoalRequirements = {
	sport: 'ride'
};

const days: readonly GoalAvailableDay[] = [
	{ weekday: 2, sport: 'ride' },
	{ weekday: 4, sport: 'ride' },
	{ weekday: 6, sport: 'ride' }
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

const input: GenerateGoalPlanInput & { template: typeof GRAN_FONDO_TEMPLATE } = {
	id: 'plan-1',
	goalName: 'Gran Fondo Sportive',
	goal,
	startDate: '2026-12-21',
	goalDate: '2027-03-15',
	timeZone: UTC,
	days,
	template: GRAN_FONDO_TEMPLATE
};

const history = [
	{
		sport: 'ride',
		loadMethod: 'powerTSS',
		activeWeeks: 6,
		weeklyMinutes: 180,
		weeklyTss: 100,
		longestSessionMinutes: 150,
		goalSpecificMinutes: null,
		elevationM: 800,
		intensityMinutes: 20
	}
] as const;

const evidence: PlanningEvidence = {
	sport: 'ride',
	loadMethod: 'powerTSS',
	asOf: '2026-12-21',
	sufficiency: 'limited',
	ftpWatts: null,
	recentWeeklyMinutes: 180,
	recentWeeklyTss: 100,
	longestSessionMinutes: 150
};

function makeRecord(catalog: readonly GoalWorkoutReference[] = workouts) {
	const required = requiredFromTemplate(GRAN_FONDO_TEMPLATE);
	const demonstrated = demonstratedFromHistory(history, 'ride');
	const assessment = assessGoal(
		required,
		demonstrated,
		projectCapacity(demonstrated, required, 1.0),
		6
	);
	const planned = generateGoalPlan({
		goal,
		days,
		startDay: input.startDate,
		goalDay: input.goalDate,
		timeZone: UTC,
		demonstrated,
		required,
		workouts: catalog
	});
	if (!planned.ok) throw new Error(planned.error);
	const result = planned.value;
	return {
		result,
		assessment,
		record: buildGoalPlanRecord(input, result, assessment, evidence, GENERATED_AT)
	};
}

describe('buildGoalPlanRecord', () => {
	it('stores the prescribed sessions in the plan weeks as planned sessions', () => {
		const { result, record } = makeRecord();
		expect(result.sessions.length).toBeGreaterThan(0);
		const stored = record.plan.weeks.flatMap((week) => week.sessions);
		expect(stored).toHaveLength(result.sessions.length);
		for (const session of stored) {
			expect(session.status).toBe('planned');
			expect(session.sport).toBe('ride');
		}
		// Every stored session keeps the planner's date, workout and minutes.
		for (const session of result.sessions) {
			const saved = stored.find((item) => item.id === session.id);
			expect(saved).toBeDefined();
			expect(saved!.date).toBe(session.date);
			expect(saved!.workoutId).toBe(session.workoutId);
			expect(saved!.minutes).toBe(session.minutes);
		}
	});

	it('labels every week and session with the phase policy for its distance to the goal day', () => {
		const { record } = makeRecord();
		const plan = record.plan;
		// The stored plan is linear periodization with priority B.
		const season: PhaseSeason = {
			startDate: plan.startDate,
			goal: { date: plan.goal.date, priority: 'B' },
			periodization: 'linear'
		};
		for (const week of plan.weeks) {
			expect(week.phase).toBe(phaseOnWeek(season, week.startDate, week.endDate));
			for (const session of week.sessions) {
				expect(session.phase).toBe(phaseOnDate(season, session.date));
			}
		}
		expect(plan.phase).toBe(phaseOnDate(season, plan.startDate));
		// A twelve-week horizon moves through several phases instead of staying base.
		const weekPhases = new Set(plan.weeks.map((week) => week.phase));
		expect(weekPhases.size).toBeGreaterThan(1);
		expect(plan.weeks.at(-1)?.phase).toBe('taper');
	});

	it('marks the plan as goal-directed with its goal data', () => {
		const { assessment, record } = makeRecord();
		const plan = record.plan;
		expect(plan.planningMode).toBe('goal-directed');
		expect(plan.dateFrame).toBe('local');
		expect(plan.timeZone).toBe(UTC);
		expect(plan.goalRequirements).toEqual(goal);
		expect(plan.goalDays).toEqual(days);
		expect(plan.goalAssessment).toEqual(assessment);
		expect(plan.revision).toBe(1);
		expect(plan.confidence).toBe(assessment.confidence);
	});

	it('keeps weekly targets when no workout fits and invents no session', () => {
		const { result, record } = makeRecord([]);
		expect(result.sessions).toHaveLength(0);
		expect(result.emptySlots.length).toBeGreaterThan(0);
		expect(record.plan.weeks.length).toBe(result.weeklyTargets.length);
		for (const week of record.plan.weeks) {
			expect(week.sessions).toHaveLength(0);
			expect(week.scheduledMinutes).toBe(0);
		}
		expect(record.plan.weeks.some((week) => week.targetMinutes > 0)).toBe(true);
		// Growth is stored as a share, as in every other plan: 0.1 is a tenth more.
		const [first, second] = record.plan.weeks;
		const share = (second!.targetMinutes - first!.targetMinutes) / first!.targetMinutes;
		expect(second!.rampRate).toBeCloseTo(share, 3);
	});

	it('sums scheduled minutes per week and lists stable workout IDs', () => {
		const { result, record } = makeRecord();
		for (const week of record.plan.weeks) {
			expect(week.scheduledMinutes).toBe(
				week.sessions.reduce((sum, session) => sum + session.minutes, 0)
			);
		}
		const expectedIds = [...new Set(result.sessions.map((session) => session.workoutId))].sort();
		expect(record.plan.workoutIds).toEqual(expectedIds);
	});

	it('writes a plan-generated audit at the generation clock reading', () => {
		const { record } = makeRecord();
		const audit = record.audit;
		expect(audit.kind).toBe('plan-generated');
		expect(audit.planId).toBe(input.id);
		expect(audit.at).toBe(GENERATED_AT);
		expect(audit.explanation).toContain('Gran Fondo Sportive');
		expect(audit.appliedRules.length).toBeGreaterThan(0);
	});

	it('carries replaces when the plan replaces an earlier one', () => {
		const { record } = makeRecord();
		expect(record.plan.replaces).toBeUndefined();
		const replaced = buildGoalPlanRecord(
			{ ...input, replaces: 'plan-0' },
			makeRecord().result,
			makeRecord().assessment,
			evidence,
			GENERATED_AT
		);
		expect(replaced.plan.replaces).toBe('plan-0');
	});

	it('is deterministic', () => {
		expect(makeRecord().record).toEqual(makeRecord().record);
	});
});

it('adds up the weekly load of rides with and without a power meter', () => {
	const entry = (over: Partial<GoalHistoryEntry>) =>
		({
			sport: 'ride',
			loadMethod: 'powerTSS',
			weeklyMinutes: 200,
			weeklyTss: 210,
			longestSessionMinutes: 90,
			...over
		}) as GoalHistoryEntry;
	const load = (history: readonly GoalHistoryEntry[]) =>
		goalEvidence(history, 'ride', '2026-12-26').recentWeeklyTss;
	expect(load([entry({}), entry({ loadMethod: 'hrTSS' }), entry({ sport: 'run' })])).toBe(420);
	expect(load([entry({ weeklyTss: null })])).toBeNull();
});
