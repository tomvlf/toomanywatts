// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import { EventBus } from '$lib/shared-kernel/events';
import { err, fixedClock } from '$lib/shared-kernel/types';
import type { GoalHistoryEntry, GoalWorkoutReference } from '../../domain/goal-ports';
import { MemoryGoalHistoryReader, MemoryGoalWorkoutCatalog } from '../../domain/goal-memory';
import {
	MemoryPlanRepository,
	memoryAdaptationEvidenceReader,
	memoryPlanningHistoryReader,
	memoryWorkoutCatalog
} from '../../domain/memory';
import type { GeneratePlanInput, Plan, PlanningEvidence } from '../../domain/model';
import { moveDays, type AthleteChange } from '../../domain/services/athlete-change';
import { GRAN_FONDO_TEMPLATE } from '../../domain/services/goal-templates';
import { AdaptAfterMissedSessions } from './AdaptAfterMissedSessions';
import { AdaptGoalPlan } from './AdaptGoalPlan';
import { ChangePlanByHand } from './ChangePlanByHand';
import { GeneratePlan } from './GeneratePlan';
import { GenerateGoalPlan } from './GoalPlan';
import { ReplanFutureWeeks } from './ReplanFutureWeeks';

/*
 * Both planners, for real: a change by hand has to survive the coach's own recalculation,
 * which runs after every activity.
 */
const evidence: PlanningEvidence = {
	asOf: '2026-01-04',
	sufficiency: 'supported',
	ftpWatts: 250,
	recentWeeklyMinutes: 200,
	recentWeeklyTss: 150,
	longestSessionMinutes: 90
};
/** Tuesday, Thursday, Saturday and Sunday. */
const season: GeneratePlanInput = {
	id: 'plan',
	goal: { id: 'goal', name: 'Gran fondo', date: '2026-03-15', priority: 'B' },
	startDate: '2026-01-05',
	availability: [
		{ weekday: 2, minutes: 90 },
		{ weekday: 4, minutes: 90 },
		{ weekday: 6, minutes: 120 },
		{ weekday: 0, minutes: 120 }
	],
	periodization: 'linear',
	evidence
};
const references = [
	...[30, 45, 60, 75, 90, 99].map((minutes) => ({
		id: `easy-${minutes}`,
		minutes,
		intensity: 'easy' as const,
		estimatedTss: Math.round(minutes * 0.6)
	})),
	{ id: 'hard-60', minutes: 60, intensity: 'hard' as const, estimatedTss: 60 }
];
const catalog = memoryWorkoutCatalog(references);
/** Wednesday of the third week. */
const TODAY = '2026-01-21';
const noon = (day: string) => fixedClock(Date.parse(`${day}T12:00:00Z`));

async function seasonPlan() {
	const repo = new MemoryPlanRepository();
	const made = await GeneratePlan(repo, catalog, noon('2026-01-05'), new EventBus())(season);
	if (!made.ok) throw Error(made.error);
	const replan = async (id: string) => {
		const result = await ReplanFutureWeeks(
			repo,
			memoryPlanningHistoryReader([{ ...evidence, asOf: '2026-01-20', recentWeeklyMinutes: 320 }]),
			catalog,
			noon(TODAY),
			new EventBus()
		)('plan', { id, explanation: 'After a ride.' });
		if (!result.ok) throw Error(result.error);
	};
	return { repo, replan, today: TODAY };
}

/** Tuesday, Thursday and Saturday, for an event. */
async function goalPlan() {
	const repo = new MemoryPlanRepository();
	const ride = { sport: 'ride', loadMethod: 'powerTSS' as const };
	const workouts: readonly GoalWorkoutReference[] = [30, 60, 90, 120, 180].flatMap((minutes) => [
		{ ...ride, id: `easy-${minutes}`, minutes, intensity: 'easy', estimatedTss: minutes },
		{ ...ride, id: `hard-${minutes}`, minutes, intensity: 'hard', estimatedTss: minutes }
	]);
	const history = (weeklyMinutes: number): readonly GoalHistoryEntry[] => [
		{
			...ride,
			activeWeeks: 6,
			weeklyMinutes,
			weeklyTss: 100,
			longestSessionMinutes: 150,
			intensityMinutes: 20
		}
	];
	const made = await GenerateGoalPlan({
		history: new MemoryGoalHistoryReader(history(180)),
		catalog: new MemoryGoalWorkoutCatalog(workouts),
		plans: repo,
		clock: noon('2026-01-05'),
		bus: new EventBus()
	})({
		id: 'plan',
		goalName: 'Gran fondo',
		goal: { sport: 'ride' },
		startDate: '2026-01-05',
		goalDate: '2026-03-15',
		timeZone: 'UTC',
		days: [2, 4, 6].map((weekday) => ({ weekday, sport: 'ride' })),
		template: GRAN_FONDO_TEMPLATE
	});
	if (!made.ok) throw Error(made.error);
	const replan = async (id: string) => {
		const result = await AdaptGoalPlan({
			repo,
			history: new MemoryGoalHistoryReader(history(60)),
			catalog: new MemoryGoalWorkoutCatalog(workouts),
			evidence: memoryAdaptationEvidenceReader({
				recordings: [],
				wellness: [],
				recordingsComplete: false,
				wellnessComplete: false
			}),
			clock: noon(TODAY),
			bus: new EventBus()
		})({ planId: 'plan' }, { id, explanation: 'After a ride.' });
		if (!result.ok) throw Error(result.error);
	};
	return { repo, replan, today: TODAY };
}

const latest = async (repo: MemoryPlanRepository): Promise<Plan> => {
	const read = await repo.get('plan');
	if (!read.ok || !read.value) throw Error('no plan');
	return read.value;
};
const sessions = (plan: Plan) => plan.weeks.flatMap((week) => week.sessions);
const on = (plan: Plan, day: string) => sessions(plan).filter((item) => item.date === day);
const change = async (repo: MemoryPlanRepository, wanted: AthleteChange, bus = new EventBus()) => {
	const result = await ChangePlanByHand(repo, catalog, noon(TODAY), bus)('plan', wanted);
	if (!result.ok) throw Error(result.error);
	return result.value;
};
const refused = async (repo: MemoryPlanRepository, wanted: AthleteChange) => {
	const result = await ChangePlanByHand(repo, catalog, noon(TODAY), new EventBus())('plan', wanted);
	return result.ok ? null : result.error;
};
/** What must hold for any plan: one session per ID, each in the week of its date. */
function sound(plan: Plan) {
	const ids = sessions(plan).map((item) => item.id);
	expect(new Set(ids).size, 'every session has its own ID').toBe(ids.length);
	for (const week of plan.weeks)
		for (const item of week.sessions)
			expect(item.date >= week.startDate && item.date <= week.endDate, item.id).toBe(true);
}

describe.each([
	['season plan', seasonPlan],
	['goal plan', goalPlan]
])('a %s', (_, make) => {
	it('keeps a workout on the day it was moved to, and its old day empty', async () => {
		const { repo, replan } = await make();
		const [saturday] = on(await latest(repo), '2026-01-24');
		await change(repo, { kind: 'move', sessionId: saturday!.id, to: '2026-01-23' });
		await replan('first');
		await replan('second');
		const plan = await latest(repo);
		expect(on(plan, '2026-01-23')).toMatchObject([
			{ id: saturday!.id, workoutId: saturday!.workoutId, movedFrom: '2026-01-24' }
		]);
		expect(on(plan, '2026-01-24')).toEqual([]);
		sound(plan);
	});

	it('keeps a workout moved into another week', async () => {
		const { repo, replan } = await make();
		const [tuesday] = on(await latest(repo), '2026-01-27');
		await change(repo, { kind: 'move', sessionId: tuesday!.id, to: '2026-01-23' });
		await replan('first');
		const plan = await latest(repo);
		expect(on(plan, '2026-01-23')).toMatchObject([{ id: tuesday!.id }]);
		expect(on(plan, '2026-01-27')).toEqual([]);
		sound(plan);
	});

	it('swaps two planned workouts and keeps both', async () => {
		const { repo, replan } = await make();
		const before = await latest(repo);
		const [thursday] = on(before, '2026-01-22');
		const [saturday] = on(before, '2026-01-24');
		const { swappedWith } = await change(repo, {
			kind: 'move',
			sessionId: thursday!.id,
			to: '2026-01-24'
		});
		expect(swappedWith?.id).toBe(saturday!.id);
		await replan('first');
		const plan = await latest(repo);
		expect(on(plan, '2026-01-24')).toMatchObject([{ id: thursday!.id }]);
		expect(on(plan, '2026-01-22')).toMatchObject([{ id: saturday!.id }]);
		sound(plan);
	});

	it('keeps a skipped workout skipped, and puts it back', async () => {
		const { repo, replan } = await make();
		const [saturday] = on(await latest(repo), '2026-01-24');
		const { undo } = await change(repo, { kind: 'skip', sessionId: saturday!.id });
		await replan('first');
		expect(on(await latest(repo), '2026-01-24')).toMatchObject([
			{ id: saturday!.id, status: 'missed' }
		]);
		await change(repo, undo);
		expect(on(await latest(repo), '2026-01-24')).toEqual([saturday]);
	});

	it('keeps an added workout, and removes only that kind', async () => {
		const { repo, replan } = await make();
		const [saturday] = on(await latest(repo), '2026-01-24');
		const added: AthleteChange = {
			kind: 'add',
			sessionId: 'mine',
			workoutId: 'easy-45',
			date: '2026-01-23'
		};
		const { undo } = await change(repo, added);
		await replan('first');
		const plan = await latest(repo);
		expect(on(plan, '2026-01-23')).toMatchObject([{ id: 'mine', minutes: 45 }]);
		sound(plan);
		expect(await refused(repo, { kind: 'remove', sessionId: saturday!.id })).toMatch(/you added/);
		await change(repo, undo);
		expect(on(await latest(repo), '2026-01-23')).toEqual([]);
	});

	it.each(['2026-01-23', '2026-01-22', '2026-01-28'])(
		'undoes a move to %s completely',
		async (to) => {
			const { repo } = await make();
			const before = await latest(repo);
			const [saturday] = on(before, '2026-01-24');
			const { undo } = await change(repo, { kind: 'move', sessionId: saturday!.id, to });
			await change(repo, undo);
			const after = await latest(repo);
			expect(sessions(after)).toEqual(sessions(before));
			expect(after.weeks.map((week) => week.scheduledMinutes)).toEqual(
				before.weeks.map((week) => week.scheduledMinutes)
			);
			expect(after.revision).toBe(before.revision + 2);
		}
	);

	it('refuses what cannot be', async () => {
		const { repo } = await make();
		const plan = await latest(repo);
		const [saturday] = on(plan, '2026-01-24');
		const [past] = on(plan, '2026-01-20');
		const move = (sessionId: string, to: string) => refused(repo, { kind: 'move', sessionId, to });
		expect(await move(saturday!.id, '2026-01-20')).toMatch(/over/);
		expect(await move(saturday!.id, '2026-01-24')).toMatch(/already/);
		expect(await move(saturday!.id, '2026-03-15')).toMatch(/outside/);
		expect(await move(saturday!.id, '2026-02-30')).toMatch(/valid/);
		expect(await move(past!.id, '2026-01-23')).toMatch(/over/);
		expect(await move('gone', '2026-01-23')).toMatch(/no longer/);
		expect(await refused(repo, { kind: 'restore', sessionId: saturday!.id })).toMatch(/skipped/);
		expect((await latest(repo)).revision).toBe(plan.revision);
	});

	it('offers eleven days without its own, the past, the goal and days after it', async () => {
		const { repo } = await make();
		const plan = await latest(repo);
		const near = moveDays(plan, on(plan, '2026-01-24')[0]!.id, TODAY);
		if (!near.ok) throw Error(near.error);
		expect(near.value.map((day) => day.date)).toEqual(
			[21, 22, 23, 25, 26, 27, 28, 29, 30, 31].map((day) => `2026-01-${day}`)
		);
		expect(near.value[1]!.swapsWith?.date).toBe('2026-01-22');
		const last = sessions(plan).at(-1)!;
		const late = moveDays(plan, last.id, TODAY);
		expect(late.ok && late.value.every((day) => day.date < '2026-03-15')).toBe(true);
	});
});

it('saves the change with its reasons, then announces it', async () => {
	const { repo } = await seasonPlan();
	const plan = await latest(repo);
	const hard = sessions(plan).filter((item) => item.intensity === 'hard' && item.date > TODAY);
	const [first, second] = hard;
	const bus = new EventBus();
	const heard: unknown[] = [];
	bus.on('PlanRevised', (event) => heard.push(event));
	const to = new Date(Date.parse(`${second!.date}T00:00:00Z`) - 86_400_000)
		.toISOString()
		.slice(0, 10);
	const { overridden } = await change(repo, { kind: 'move', sessionId: first!.id, to }, bus);
	expect(overridden.map((rule) => rule.id)).toContain('hard-spacing');
	const audit = await repo.listAudit('plan');
	expect(audit.ok && audit.value.at(-1)).toMatchObject({
		kind: 'plan-adapted',
		fromRevision: 1,
		toRevision: 2,
		appliedRules: [{ id: 'athlete-change' }]
	});
	expect(heard).toEqual([
		{
			id: 'plan:athlete:2',
			planId: 'plan',
			revision: 2,
			auditId: 'plan:athlete:2',
			source: 'athlete'
		}
	]);
});

it('names the rules an added hard workout goes past', async () => {
	const { repo } = await seasonPlan();
	const hard = sessions(await latest(repo)).find(
		(item) => item.intensity === 'hard' && item.date > TODAY
	)!;
	const date = new Date(Date.parse(`${hard.date}T00:00:00Z`) + 86_400_000)
		.toISOString()
		.slice(0, 10);
	const { overridden } = await change(repo, {
		kind: 'add',
		sessionId: 'mine',
		workoutId: 'hard-60',
		date
	});
	expect(overridden.map((rule) => rule.id)).toContain('hard-spacing');
});

it('passes a failing store on and announces nothing', async () => {
	const { repo } = await seasonPlan();
	const [saturday] = on(await latest(repo), '2026-01-24');
	repo.saveAdapted = async () => err('disk full');
	const bus = new EventBus();
	let heard = 0;
	bus.on('PlanRevised', () => heard++);
	const result = await ChangePlanByHand(
		repo,
		catalog,
		noon(TODAY),
		bus
	)('plan', {
		kind: 'skip',
		sessionId: saturday!.id
	});
	expect(result).toEqual(err('Cannot save your plan: disk full'));
	expect(heard).toBe(0);
});

it('keeps two hard days next to each other when the athlete moved one there', async () => {
	const { repo } = await seasonPlan();
	const [first, second] = sessions(await latest(repo)).filter(
		(item) => item.intensity === 'hard' && item.date > TODAY
	);
	const to = new Date(Date.parse(`${second!.date}T00:00:00Z`) - 86_400_000)
		.toISOString()
		.slice(0, 10);
	await change(repo, { kind: 'move', sessionId: first!.id, to });
	const checked = await AdaptAfterMissedSessions(
		repo,
		memoryAdaptationEvidenceReader({
			recordings: [],
			wellness: [],
			recordingsComplete: false,
			wellnessComplete: false
		}),
		catalog,
		noon(TODAY),
		new EventBus()
	)({ planId: 'plan', missedSessionIds: [] });
	expect(checked.ok).toBe(true);
	const plan = await latest(repo);
	expect(on(plan, to)).toMatchObject([{ id: first!.id, intensity: 'hard' }]);
	expect(on(plan, second!.date)).toMatchObject([{ id: second!.id, intensity: 'hard' }]);
});
