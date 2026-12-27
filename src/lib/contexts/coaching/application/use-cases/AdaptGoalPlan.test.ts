// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it, vi } from 'vitest';
import { EventBus } from '$lib/shared-kernel/events';
import { fixedClock, ok } from '$lib/shared-kernel/types';
import type { GeneratePlanInput, Plan, PlanGeneratedAuditEntry } from '../../domain/model';
import type { GoalHistoryEntry, GoalWorkoutReference } from '../../domain/goal-ports';
import type { GoalAvailableDay, GoalRequirements, GoalRoute } from '../../domain/goal-model';
import {
	MemoryPlanRepository,
	memoryAdaptationEvidenceReader,
	memoryWorkoutCatalog
} from '../../domain/memory';
import { MemoryGoalHistoryReader, MemoryGoalWorkoutCatalog } from '../../domain/goal-memory';
import { GRAN_FONDO_TEMPLATE } from '../../domain/services/goal-templates';
import { phaseOnDate, phaseOnWeek, type PhaseSeason } from '../../domain/services/phase-policy';
import { AdaptGoalPlan } from './AdaptGoalPlan';
import { GenerateGoalPlan } from './GoalPlan';
import { GeneratePlan } from './GeneratePlan';

const UTC = 'UTC';
const genClock = fixedClock(Date.parse('2026-12-21T12:00:00Z'));
const adaptClock = fixedClock(Date.parse('2027-01-04T12:00:00Z'));
const noEvidenceReader = () =>
	memoryAdaptationEvidenceReader({
		recordings: [],
		wellness: [],
		recordingsComplete: false,
		wellnessComplete: false
	});

const goal: GoalRequirements = {
	sport: 'ride'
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

async function seedGoalPlan(
	repo: MemoryPlanRepository,
	route?: GoalRoute,
	availableDays: readonly GoalAvailableDay[] = days
) {
	const generate = GenerateGoalPlan({
		history: new MemoryGoalHistoryReader(history(180)),
		catalog: new MemoryGoalWorkoutCatalog(workouts),
		plans: repo,
		clock: genClock,
		bus: new EventBus()
	});
	const created = await generate({
		id: 'plan-1',
		goalName: 'Gran Fondo Sportive',
		goal,
		startDate: '2026-12-21',
		goalDate: '2027-01-18',
		timeZone: UTC,
		days: availableDays,
		template: GRAN_FONDO_TEMPLATE,
		...(route && { route })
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
		evidence: noEvidenceReader(),
		clock: adaptClock,
		bus
	});
}

describe('AdaptGoalPlan', () => {
	it("keeps planning for the athlete's own road, also when the route is long gone", async () => {
		const repo = new MemoryPlanRepository();
		const required = { weeklyMinutes: 600, longestSessionMinutes: 260, intensityMinutes: 120 };
		// Nothing here can read a route: the plan has to do with its own frozen copy.
		const plan = await seedGoalPlan(repo, {
			routeId: 'removed',
			name: 'Round the lake',
			lengthM: 120_000,
			climbedM: 1500,
			estimatedMinutes: 380,
			required
		});
		const result = await adaptDeps(
			repo,
			new EventBus(),
			60
		)({ planId: plan.id }, { id: 'adapt-route', explanation: 'A ride was saved.' });
		expect(result).toMatchObject({ ok: true, value: { planRevision: plan.revision + 1 } });
		const saved = await repo.get(plan.id);
		if (!saved.ok || !saved.value) throw Error('plan missing');
		expect(saved.value.goalRoute).toEqual(plan.goalRoute);
		expect(saved.value.goalAssessment?.required).toMatchObject(required);
	});

	it('replans future weeks from updated history and preserves past sessions', async () => {
		const repo = new MemoryPlanRepository();
		const plan = await seedGoalPlan(repo);
		const before = plan.weeks.flatMap((week) => week.sessions);
		const bus = new EventBus();
		const emitted = vi.fn();
		bus.on('PlanAdapted', emitted);
		const adapt = adaptDeps(repo, bus, 60);
		const result = await adapt(
			{ planId: plan.id },
			{ id: 'adapt-1', explanation: 'History dropped.' }
		);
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
		const first = await adapt(
			{ planId: plan.id },
			{ id: 'adapt-1', explanation: 'History dropped.' }
		);
		expect(first.ok).toBe(true);
		const replay = await adapt(
			{ planId: plan.id },
			{ id: 'adapt-1', explanation: 'History dropped.' }
		);
		expect(replay.ok).toBe(true);
		if (replay.ok && replay.value) expect(replay.value.planRevision).toBe(plan.revision + 1);

		const unchanged = await adapt(
			{ planId: plan.id },
			{ id: 'adapt-2', explanation: 'Same history.' }
		);
		expect(unchanged).toEqual(ok(null));
		const saved = await repo.get(plan.id);
		expect(saved.ok).toBe(true);
		if (saved.ok && saved.value) expect(saved.value.revision).toBe(plan.revision + 1);
	});

	it('labels rebuilt weeks and sessions with the phase policy for their distance to the goal day', async () => {
		const repo = new MemoryPlanRepository();
		const plan = await seedGoalPlan(repo);
		const bus = new EventBus();
		const adapt = adaptDeps(repo, bus, 60);
		const result = await adapt(
			{ planId: plan.id },
			{ id: 'adapt-phases', explanation: 'History dropped.' }
		);
		expect(result.ok).toBe(true);
		if (!result.ok || !result.value) throw Error('adaptation did not run');
		const saved = await repo.get(plan.id);
		if (!saved.ok || !saved.value) throw Error('plan missing');
		const adapted = saved.value;
		const season: PhaseSeason = {
			startDate: adapted.startDate,
			goal: { date: adapted.goal.date, priority: adapted.goal.priority },
			periodization: adapted.periodization
		};
		const today = '2027-01-04';
		for (const week of adapted.weeks) {
			// Weeks entirely before today are kept exactly as saved.
			if (week.endDate < today) continue;
			expect(week.phase).toBe(phaseOnWeek(season, week.startDate, week.endDate));
			for (const session of week.sessions) {
				// Sessions dated today or earlier are kept exactly as saved.
				if (session.date <= today) continue;
				expect(session.phase).toBe(phaseOnDate(season, session.date));
			}
		}
		// The rebuilt horizon reaches build and taper instead of staying base.
		const rebuiltPhases = new Set(
			adapted.weeks.filter((week) => week.endDate >= today).map((week) => week.phase)
		);
		expect(rebuiltPhases.has('build')).toBe(true);
		expect(rebuiltPhases.has('taper')).toBe(true);
	});

	it.each(['2027-01-06', '2027-01-11', '2027-01-13', '2027-01-15'])(
		'keeps the taper of the saved plan when it is recalculated on %s',
		async (today) => {
			// Goal on Monday 2027-01-18: the taper is 11-17 January, Thursday 14 its one hard day.
			const catalog = new MemoryGoalWorkoutCatalog(
				(['easy', 'hard'] as const).flatMap((intensity) =>
					Array.from({ length: 40 }, (_, i) => ({
						id: `${intensity}-${20 + i * 5}`,
						sport: 'ride',
						minutes: 20 + i * 5,
						intensity,
						estimatedTss: null
					}))
				)
			);
			const repo = new MemoryPlanRepository();
			const plan = await seedGoalPlan(repo);
			const result = await AdaptGoalPlan({
				repo,
				history: new MemoryGoalHistoryReader(history(300)),
				catalog,
				evidence: noEvidenceReader(),
				clock: fixedClock(Date.parse(`${today}T12:00:00Z`)),
				bus: new EventBus()
			})({ planId: plan.id }, { id: 'adapt-taper', explanation: 'New ride.' });
			if (!result.ok) throw Error(result.error);
			const saved = await repo.get(plan.id);
			if (!saved.ok || !saved.value) throw Error('plan missing');
			const lastWeek = saved.value.weeks.at(-1)!;
			const rebuilt = lastWeek.sessions.filter((session) => session.date > today);
			expect(
				rebuilt.filter((session) => session.intensity === 'hard').map((session) => session.date)
			).toEqual(today < '2027-01-14' ? ['2027-01-14'] : []);
			expect(Math.max(...rebuilt.map((session) => session.minutes))).toBeLessThanOrEqual(80);
			// The week from 4 January is a normal week, the last one 55% of it.
			// This athlete keeps up, so every replan day finds the targets the plan was made with.
			expect(lastWeek.targetMinutes).toBe(198);
			expect(saved.value.weeks.map((week) => week.targetMinutes)).toEqual(
				plan.weeks.map((week) => week.targetMinutes)
			);
		}
	);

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
			memoryWorkoutCatalog([
				{ id: 'endurance', minutes: 30, intensity: 'easy', estimatedTss: null }
			]),
			genClock,
			new EventBus()
		)(legacyInput);
		if (!generated.ok) throw Error(generated.error);
		const adapt = adaptDeps(repo, new EventBus(), 60);
		const legacyResult = await adapt(
			{ planId: 'legacy' },
			{ id: 'adapt-legacy', explanation: 'No.' }
		);
		expect(legacyResult.ok).toBe(false);
		if (!legacyResult.ok) expect(legacyResult.error).toContain('not goal-directed');

		const plan = await seedGoalPlan(repo);
		const unknown = { ...plan, id: 'plan-unknown', goalTemplateId: 'unknown-template' };
		const audit = await repo.listAudit(plan.id);
		const generatedAudit = audit.ok
			? audit.value.find((entry) => entry.kind === 'plan-generated')
			: undefined;
		if (!generatedAudit || generatedAudit.kind !== 'plan-generated') throw Error('audit missing');
		await repo.saveGenerated(unknown, {
			...generatedAudit,
			id: 'generated-unknown',
			planId: unknown.id
		});
		const unknownResult = await adapt(
			{ planId: unknown.id },
			{ id: 'adapt-unknown', explanation: 'No.' }
		);
		expect(unknownResult.ok).toBe(false);
		if (!unknownResult.ok) expect(unknownResult.error).toContain('goal-template-unavailable');
	});

	it('keeps a session completed earlier the same day when adapting', async () => {
		const repo = new MemoryPlanRepository();
		const plan = await seedGoalPlan(repo);
		// Use a prescribed session date as "today" for the adaptation, so the
		// plan has both earlier and later sessions around it.
		const prescribed = plan.weeks.flatMap((week) => week.sessions);
		const todaysSession = prescribed[Math.floor(prescribed.length / 2)];
		expect(todaysSession).toBeDefined();
		if (!todaysSession) return;
		const today = todaysSession.date;

		// The athlete completes today's session earlier the same day.
		const completedPlan: Plan = {
			...plan,
			id: 'plan-2',
			weeks: plan.weeks.map((week) => ({
				...week,
				sessions: week.sessions.map((session) =>
					session.id === todaysSession.id
						? {
								...session,
								status: 'completed' as const,
								completedBy: { recordingId: 'recording-1', match: 'linked' as const }
							}
						: session
				)
			}))
		};
		const audit = await repo.listAudit(plan.id);
		if (!audit.ok) throw new Error(audit.error);
		const generatedAudit = audit.value.find(
			(entry): entry is PlanGeneratedAuditEntry => entry.kind === 'plan-generated'
		);
		if (!generatedAudit) throw new Error('generated audit missing');
		const savedCopy = await repo.saveGenerated(completedPlan, {
			...generatedAudit,
			id: 'generated-2',
			planId: 'plan-2'
		});
		expect(savedCopy.ok).toBe(true);

		// Adapt on the same day with a changed history so the prescription is rewritten.
		const adapt = AdaptGoalPlan({
			repo,
			history: new MemoryGoalHistoryReader(history(60)),
			catalog: new MemoryGoalWorkoutCatalog(workouts),
			evidence: noEvidenceReader(),
			clock: fixedClock(Date.parse(`${today}T12:00:00Z`)),
			bus: new EventBus()
		});
		const result = await adapt(
			{ planId: 'plan-2' },
			{ id: 'adapt-today', explanation: 'History dropped.' }
		);
		expect(result.ok).toBe(true);
		if (!result.ok || !result.value) throw new Error('adaptation did not run');

		const saved = await repo.get('plan-2');
		expect(saved.ok).toBe(true);
		if (!saved.ok || !saved.value) throw new Error('plan missing');
		const kept = saved.value.weeks
			.flatMap((week) => week.sessions)
			.find((session) => session.id === todaysSession.id);
		expect(kept, 'the completed session of today must survive the rewrite').toBeDefined();
		expect(kept?.status).toBe('completed');
		expect(kept?.completedBy).toEqual({ recordingId: 'recording-1', match: 'linked' });
	});

	it('eases tomorrow after a heavy ride today and keeps the reduction on later replans', async () => {
		const repo = new MemoryPlanRepository();
		const base = await seedGoalPlan(repo, undefined, [
			{ weekday: 1, sport: 'ride' },
			{ weekday: 2, sport: 'ride' },
			{ weekday: 3, sport: 'ride' }
		]);
		const sessions = base.weeks.flatMap((week) => week.sessions);
		const today = sessions.find((session) => session.date === '2027-01-04');
		const tomorrow = sessions.find((session) => session.date === '2027-01-05');
		if (!today || !tomorrow) throw Error('consecutive sessions missing');
		expect(tomorrow.intensity).toBe('hard');
		const heavyPlan: Plan = {
			...base,
			id: 'plan-heavy',
			weeks: base.weeks.map((week) => ({
				...week,
				sessions: week.sessions.map((session) =>
					session.id === today.id
						? {
								...session,
								status: 'completed' as const,
								intensity: 'hard' as const,
								workoutId: 'tempo-60',
								minutes: 60,
								estimatedTss: 70,
								completedBy: { recordingId: 'heavy-ride', match: 'linked' as const }
							}
						: session
				)
			}))
		};
		const audit = await repo.listAudit(base.id);
		if (!audit.ok) throw Error(audit.error);
		const generated = audit.value.find(
			(entry): entry is PlanGeneratedAuditEntry => entry.kind === 'plan-generated'
		);
		if (!generated) throw Error('generated audit missing');
		const copied = await repo.saveGenerated(heavyPlan, {
			...generated,
			id: 'generated-heavy',
			planId: heavyPlan.id
		});
		expect(copied.ok).toBe(true);
		const adapt = AdaptGoalPlan({
			repo,
			history: new MemoryGoalHistoryReader(history(180)),
			catalog: new MemoryGoalWorkoutCatalog(workouts),
			evidence: memoryAdaptationEvidenceReader({
				recordings: [
					{
						id: 'heavy-ride',
						sport: 'ride',
						loadMethod: 'powerTSS',
						recordedAt: Date.parse('2027-01-04T11:00:00Z'),
						plannedSessionId: today.id,
						durationMinutes: 120,
						tss: 200,
						zoneMinutesTotal: null,
						z1z2Minutes: null,
						z4plusMinutes: null,
						z5plusMinutes: null,
						sessionRpe: null
					}
				],
				wellness: [],
				recordingsComplete: false,
				wellnessComplete: false
			}),
			clock: adaptClock,
			bus: new EventBus()
		});
		const result = await adapt(
			{ planId: heavyPlan.id },
			{ id: 'heavy-ride', explanation: 'A heavy ride was saved.' }
		);
		expect(result.ok).toBe(true);
		if (!result.ok || !result.value) throw Error('daily load did not adapt the goal plan');
		expect(result.value.planRevision).toBe(heavyPlan.revision + 1);
		expect(result.value.audit.changedSessionIds).toContain(tomorrow.id);
		expect(result.value.audit.appliedRules.map((rule) => rule.id)).toEqual(
			expect.arrayContaining(['guardrail-today-hard', 'goal-load-adaptation'])
		);
		const saved = await repo.get(heavyPlan.id);
		if (!saved.ok || !saved.value) throw Error('adapted plan missing');
		const eased = saved.value.weeks
			.flatMap((week) => week.sessions)
			.find((session) => session.id === tomorrow.id);
		expect(eased).toMatchObject({
			status: 'planned',
			workoutId: 'easy-90',
			intensity: 'easy',
			minutes: 90,
			estimatedTss: 60
		});
		const replay = await adapt(
			{ planId: heavyPlan.id },
			{ id: 'heavy-ride', explanation: 'A heavy ride was saved.' }
		);
		expect(replay).toEqual(result);
		const second = await adapt(
			{ planId: heavyPlan.id },
			{ id: 'heavy-ride-recheck', explanation: 'The same evidence was checked again.' }
		);
		expect(second).toEqual(ok(null));
		const afterRecheck = await repo.get(heavyPlan.id);
		if (!afterRecheck.ok || !afterRecheck.value) throw Error('rechecked plan missing');
		expect(afterRecheck.value.revision).toBe(heavyPlan.revision + 1);
		expect(
			afterRecheck.value.weeks
				.flatMap((week) => week.sessions)
				.find((session) => session.id === tomorrow.id)?.intensity
		).toBe('easy');
	});

	it('rejects a plan with a blank timezone instead of rejecting', async () => {
		const repo = new MemoryPlanRepository();
		const plan = await seedGoalPlan(repo);
		const audit = await repo.listAudit(plan.id);
		if (!audit.ok) throw new Error(audit.error);
		const generatedAudit = audit.value.find(
			(entry): entry is PlanGeneratedAuditEntry => entry.kind === 'plan-generated'
		);
		if (!generatedAudit) throw new Error('generated audit missing');
		const broken: Plan = { ...plan, id: 'plan-blank-zone', timeZone: '' };
		expect(
			(
				await repo.saveGenerated(broken, {
					...generatedAudit,
					id: 'generated-blank',
					planId: broken.id
				})
			).ok
		).toBe(true);

		const adapt = adaptDeps(repo, new EventBus(), 60);
		const result = await adapt({ planId: broken.id }, { id: 'adapt-blank', explanation: 'No.' });
		expect(result.ok).toBe(false);
		if (!result.ok) expect(result.error).toContain('Timezone is required');
	});

	it('returns a planner input error as err instead of throwing', async () => {
		const repo = new MemoryPlanRepository();
		const plan = await seedGoalPlan(repo);
		const audit = await repo.listAudit(plan.id);
		if (!audit.ok) throw new Error(audit.error);
		const generatedAudit = audit.value.find(
			(entry): entry is PlanGeneratedAuditEntry => entry.kind === 'plan-generated'
		);
		if (!generatedAudit) throw new Error('generated audit missing');
		// No weekdays selected: the planner rejects the input.
		const broken: Plan = { ...plan, id: 'plan-no-days', goalDays: [] };
		expect(
			(
				await repo.saveGenerated(broken, {
					...generatedAudit,
					id: 'generated-no-days',
					planId: broken.id
				})
			).ok
		).toBe(true);

		const adapt = adaptDeps(repo, new EventBus(), 60);
		const result = await adapt({ planId: broken.id }, { id: 'adapt-no-days', explanation: 'No.' });
		expect(result.ok).toBe(false);
		if (!result.ok) expect(result.error).toContain('At least one weekday');
	});
});
