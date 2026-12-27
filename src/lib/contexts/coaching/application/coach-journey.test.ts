// SPDX-License-Identifier: Apache-2.0
// One plan through several use cases: what one of them saves, the next must not undo.
import { expect, it } from 'vitest';
import { EventBus } from '$lib/shared-kernel/events';
import { fixedClock } from '$lib/shared-kernel/types';
import {
	MemoryPlanRepository,
	memoryAdaptationEvidenceReader,
	memoryPlanningHistoryReader,
	memoryWorkoutCatalog
} from '../domain/memory';
import { MemoryGoalHistoryReader, MemoryGoalWorkoutCatalog } from '../domain/goal-memory';
import type { GoalHistoryEntry } from '../domain/goal-ports';
import type {
	AdaptationRecording,
	Plan,
	PlanningEvidence,
	WorkoutReference
} from '../domain/model';
import { adaptPlan } from '../domain/services/adaptive';
import { GRAN_FONDO_TEMPLATE } from '../domain/services/goal-templates';
import { buildSeasonPlan } from '../domain/services/season-planner';
import { AdaptGoalPlan } from './use-cases/AdaptGoalPlan';
import { GeneratePlan } from './use-cases/GeneratePlan';
import { GetTodaysSession } from './use-cases/GetTodaysSession';
import { GenerateGoalPlan } from './use-cases/GoalPlan';
import { ReplanFutureWeeks } from './use-cases/ReplanFutureWeeks';
import { RevisePlan } from './use-cases/RevisePlan';

const library: WorkoutReference[] = [20, 30, 45, 60, 75, 90, 105, 120, 150, 180, 210, 240].flatMap(
	(minutes) => [
		{
			id: `easy-${minutes}`,
			sport: 'ride',
			minutes,
			intensity: 'easy' as const,
			estimatedTss: minutes * 0.6,
			loadMethod: 'powerTSS' as const
		},
		{
			id: `hard-${minutes}`,
			sport: 'ride',
			minutes,
			intensity: 'hard' as const,
			estimatedTss: minutes,
			loadMethod: 'powerTSS' as const
		}
	]
);
const goalCatalog = new MemoryGoalWorkoutCatalog(
	library.map((item) => ({ ...item, sport: 'ride' }))
);
const catalog = memoryWorkoutCatalog(library);
const history = (activeWeeks = 8): GoalHistoryEntry[] => [
	{
		sport: 'ride',
		loadMethod: 'powerTSS',
		activeWeeks,
		weeklyMinutes: 300,
		weeklyTss: 200,
		longestSessionMinutes: 150,
		intensityMinutes: 20
	}
];
const evening = (day: string) => fixedClock(Date.parse(`${day}T18:00:00Z`));
const source = { kind: 'ai', model: 'model', toolCallId: 'call' } as const;
const sessionsOf = (plan: Plan) => plan.weeks.flatMap((week) => week.sessions);
const shape = (plan: Plan) =>
	sessionsOf(plan).map(({ id, date, workoutId, intensity }) => ({
		id,
		date,
		workoutId,
		intensity
	}));

async function load(repo: MemoryPlanRepository, id: string): Promise<Plan> {
	const saved = await repo.get(id);
	if (!saved.ok || !saved.value) throw Error('plan missing');
	return saved.value;
}

async function goalPlan(activeWeeks = 8, startDate = '2027-01-04') {
	const repo = new MemoryPlanRepository();
	const created = await GenerateGoalPlan({
		history: new MemoryGoalHistoryReader(history(activeWeeks)),
		catalog: goalCatalog,
		plans: repo,
		clock: evening('2027-01-04'),
		bus: new EventBus()
	})({
		id: 'goal',
		goalName: 'Gran fondo',
		goal: { sport: 'ride' },
		startDate,
		goalDate: '2027-04-12',
		timeZone: 'UTC',
		days: [{ weekday: 1 }, { weekday: 3 }, { weekday: 6 }],
		template: GRAN_FONDO_TEMPLATE
	});
	if (!created.ok) throw Error(created.error);
	return { repo, plan: await load(repo, 'goal') };
}

const adaptOn = (repo: MemoryPlanRepository, day: string, activeWeeks = 8) =>
	AdaptGoalPlan({
		repo,
		history: new MemoryGoalHistoryReader(history(activeWeeks)),
		catalog: goalCatalog,
		evidence: memoryAdaptationEvidenceReader({
			recordings: [],
			wellness: [],
			recordingsComplete: false,
			wellnessComplete: false
		}),
		clock: evening(day),
		bus: new EventBus()
	})({ planId: 'goal' }, { id: `adapt-${day}`, explanation: 'Review.' });

it('offers every hard session of a goal plan, with a warning only on a short history', async () => {
	for (const activeWeeks of [8, 1]) {
		const { repo, plan } = await goalPlan(activeWeeks);
		const hard = sessionsOf(plan).filter((session) => session.intensity === 'hard');
		expect(hard.length).toBeGreaterThan(5);
		for (const session of hard) {
			const decision = await GetTodaysSession(repo, evening(session.date), new EventBus())('goal');
			if (!decision.ok) throw Error(decision.error);
			expect(decision.value.session?.id).toBe(session.id);
			const ids = decision.value.appliedRules.map(({ id }) => id);
			expect(ids.includes('goal-hard-session-warning')).toBe(activeWeeks === 1);
			expect(ids).not.toContain('missing-or-limited-evidence');
		}
	}
});

it('keeps the week and its roles when a goal plan is replanned on every training day', async () => {
	const { repo, plan } = await goalPlan();
	const roles = (value: Plan) =>
		sessionsOf(value).map((session) => `${session.date} ${session.id.split('-').at(-1)}`);
	for (let day = 0; day < 35; day++) {
		const date = new Date(Date.parse('2027-01-04') + day * 86_400_000).toISOString().slice(0, 10);
		const adapted = await adaptOn(repo, date);
		if (!adapted.ok) throw Error(adapted.error);
	}
	const after = await load(repo, 'goal');
	expect(roles(after)).toEqual(roles(plan));
	expect(after.weeks.map(({ startDate, endDate }) => [startDate, endDate])).toEqual(
		plan.weeks.map(({ startDate, endDate }) => [startDate, endDate])
	);
	expect(after.weeks[1]!.sessions.filter((s) => s.intensity === 'hard')).toHaveLength(1);
});

it('leaves a goal plan that has not started yet alone', async () => {
	const { repo, plan } = await goalPlan(8, '2027-01-11');
	expect(await adaptOn(repo, '2027-01-05')).toEqual({ ok: true, value: null });
	expect(await load(repo, 'goal')).toEqual(plan);
});

it('audits only the goal sessions that changed and saves a changed confidence', async () => {
	const { repo, plan } = await goalPlan();
	const adapted = await adaptOn(repo, '2027-01-04', 1);
	if (!adapted.ok || !adapted.value) throw Error('confidence change was not saved');
	expect(adapted.value.audit.changedSessionIds).toEqual([]);
	expect(adapted.value.audit.changes).toEqual([]);
	const after = await load(repo, 'goal');
	expect(after.confidence).toBe('low');
	expect(shape(after)).toEqual(shape(plan));
});

it('gives goal sessions the load method of their workout', async () => {
	const { plan } = await goalPlan();
	expect(new Set(sessionsOf(plan).map(({ loadMethod }) => loadMethod))).toEqual(
		new Set(['powerTSS'])
	);
});

it('keeps an AI revision when a goal plan is recalculated', async () => {
	const { repo, plan } = await goalPlan();
	const target = plan.weeks[1]!.sessions[1]!;
	const revised = await RevisePlan(
		repo,
		catalog,
		evening('2027-01-04'),
		new EventBus()
	)({
		planId: 'goal',
		expectedRevision: plan.revision,
		changes: [{ sessionId: target.id, workoutId: 'easy-20' }],
		reason: 'Tired.',
		source
	});
	if (!revised.ok) throw Error(revised.error);
	expect((await adaptOn(repo, '2027-01-04', 1)).ok).toBe(true);
	const after = await load(repo, 'goal');
	expect(sessionsOf(after).filter(({ date }) => date === target.date)).toMatchObject([
		{ id: target.id, workoutId: 'easy-20' }
	]);
});

const evidence: PlanningEvidence = {
	asOf: '2026-01-04',
	sufficiency: 'supported',
	ftpWatts: 250,
	recentWeeklyMinutes: 200,
	recentWeeklyTss: 150,
	longestSessionMinutes: 90
};

it.each(['easy-20', 'hard-60'])(
	'keeps the AI revision to %s when a season plan is replanned',
	async (workoutId) => {
		const repo = new MemoryPlanRepository();
		const created = await GeneratePlan(
			repo,
			catalog,
			evening('2026-01-05'),
			new EventBus()
		)({
			id: 'season',
			goal: { id: 'goal', name: 'Fitness', date: '2026-03-15', priority: 'B' },
			startDate: '2026-01-05',
			availability: [2, 4, 6].map((weekday) => ({ weekday, minutes: 90 })),
			periodization: 'linear',
			evidence
		});
		if (!created.ok) throw Error(created.error);
		const target = created.value.weeks[1]!.sessions[1]!;
		const revised = await RevisePlan(
			repo,
			catalog,
			evening('2026-01-06'),
			new EventBus()
		)({
			planId: 'season',
			expectedRevision: 1,
			changes: [{ sessionId: target.id, workoutId }],
			reason: 'The athlete asked.',
			source
		});
		if (!revised.ok) throw Error(revised.error);
		const replanned = await ReplanFutureWeeks(
			repo,
			memoryPlanningHistoryReader([{ ...evidence, asOf: '2026-01-06', recentWeeklyMinutes: 260 }]),
			catalog,
			evening('2026-01-06'),
			new EventBus()
		)('season', { id: 'ride', explanation: 'New ride.' });
		if (!replanned.ok) throw Error(replanned.error);
		expect(replanned.value.audit).not.toBeNull();
		const after = await load(repo, 'season');
		const days = sessionsOf(after).map(({ date }) => date);
		expect(days).toEqual([...days].sort());
		expect(new Set(days).size).toBe(days.length);
		expect(sessionsOf(after).find(({ id }) => id === target.id)?.workoutId).toBe(workoutId);
		const hard = sessionsOf(after).filter(({ intensity }) => intensity === 'hard');
		for (const [index, session] of hard.entries())
			if (index)
				expect(Date.parse(session.date) - Date.parse(hard[index - 1]!.date)).toBeGreaterThanOrEqual(
					2 * 86_400_000
				);
	}
);

it('cuts a week by 15% once, however often the same recordings are checked', () => {
	const at = Date.parse('2026-01-23T10:00:00Z');
	const built = buildSeasonPlan(
		{
			id: 'season',
			startDate: '2026-01-01',
			goal: { id: 'goal', name: 'Fitness', date: '2026-04-01', priority: 'A' },
			availability: [1, 2, 4, 6].map((weekday) => ({ weekday, minutes: 120 })),
			periodization: 'reverse-linear',
			evidence: {
				...evidence,
				asOf: '2026-01-01',
				ftpWatts: 200,
				recentWeeklyMinutes: 300,
				recentWeeklyTss: 300
			}
		},
		library,
		Date.parse('2026-01-01T10:00:00Z')
	);
	if (!built.ok) throw Error(built.error);
	const recordings: AdaptationRecording[] = Array.from({ length: 14 }, (_, index) => ({
		id: `ride-${index}`,
		sport: 'ride',
		loadMethod: 'powerTSS',
		recordedAt: Date.parse('2026-01-09T08:00:00Z') + index * 86_400_000,
		plannedSessionId: null,
		durationMinutes: 60,
		tss: 50,
		zoneMinutesTotal: null,
		z1z2Minutes: null,
		z4plusMinutes: null,
		z5plusMinutes: null,
		sessionRpe: null
	}));
	const check = (plan: Plan) => {
		const result = adaptPlan({
			plan,
			at,
			confirmedMissedSessionIds: [],
			evidence: { recordings, wellness: [], recordingsComplete: true, wellnessComplete: false },
			workouts: library
		});
		if (!result.ok) throw Error(result.error);
		return result.value;
	};
	const next = (plan: Plan) => plan.weeks.find((week) => week.startDate > '2026-01-23')!;
	const first = check(built.value);
	expect(next(first.plan).targetTss).toBe(Math.floor(next(built.value).targetTss! * 0.85));
	const second = check(first.plan);
	expect(second.plan).toEqual(first.plan);
	expect(second.appliedRules.map(({ id }) => id)).toContain('guardrail-training-monotony');
});
