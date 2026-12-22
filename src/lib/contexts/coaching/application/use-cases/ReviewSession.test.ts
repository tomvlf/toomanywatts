// SPDX-License-Identifier: Apache-2.0
import { expect, it, vi } from 'vitest';
import { EventBus } from '$lib/shared-kernel/events';
import { err, fixedClock, ok } from '$lib/shared-kernel/types';
import {
	MemoryPlanRepository,
	memoryRecordingReader,
	memoryWorkoutCatalog
} from '../../domain/memory';
import type { GeneratePlanInput, Plan, SessionReview } from '../../domain/model';
import { AdaptAfterMissedSessions } from './AdaptAfterMissedSessions';
import { GeneratePlan } from './GeneratePlan';
import { GetTodaysSession } from './GetTodaysSession';
import { ReviewSession } from './ReviewSession';

const input: GeneratePlanInput = {
	id: 'plan',
	startDate: '2026-01-01',
	goal: { id: 'goal', name: 'Fondo', date: '2026-03-01', priority: 'A' },
	availability: [
		{ weekday: 2, minutes: 60 },
		{ weekday: 4, minutes: 60 },
		{ weekday: 6, minutes: 60 }
	],
	weeklyMinutes: 240,
	volumeTier: 'low',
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
const catalog = memoryWorkoutCatalog([
	{ id: 'endurance', minutes: 30, intensity: 'easy', estimatedTss: null }
]);
const clock = fixedClock(Date.parse('2026-01-01T10:00:00Z'));

async function seedPlan(repo: MemoryPlanRepository): Promise<Plan> {
	const result = await GeneratePlan(repo, catalog, clock, new EventBus())(input);
	if (!result.ok) throw Error(result.error);
	return result.value;
}

it.each([
	[25, ['session-short']],
	[35, ['session-over']],
	[30, []],
	[null, []]
] as const)(
	'reviews saved duration %s without changing other sessions and audits before emitting',
	async (actualMinutes, durationRules) => {
		const repo = new MemoryPlanRepository();
		const plan = await seedPlan(repo);
		const plannedSession = plan.weeks
			.flatMap((week) => week.sessions)
			.find((item) => item.date === '2026-01-01');
		expect(plannedSession).toBeDefined();
		if (!plannedSession) return;

		const bus = new EventBus();
		const errors = vi.fn();
		let auditSaved = false;
		const recordReview = repo.recordSessionReview.bind(repo);
		vi.spyOn(repo, 'recordSessionReview').mockImplementation(async (...args) => {
			const result = await recordReview(...args);
			auditSaved = result.ok;
			return result;
		});
		const reviewed = new Promise<{ auditId: string; recordingId: string }>((resolve) => {
			bus.on('SessionReviewed', (event) => {
				expect(auditSaved).toBe(true);
				resolve(event);
			});
		});
		ReviewSession(
			repo,
			memoryRecordingReader([{ id: 'recording', durationMinutes: actualMinutes, tss: null }]),
			clock,
			bus,
			errors
		);

		bus.emit('SessionSaved', {
			id: 'recording',
			planId: plan.id,
			plannedSessionId: plannedSession.id
		});
		const event = await reviewed;
		expect(event.recordingId).toBe('recording');
		expect(event.auditId).toContain(plannedSession.id);
		expect(errors).not.toHaveBeenCalled();
		expect(await repo.get(plan.id)).toEqual(
			ok({
				...plan,
				revision: plan.revision + 1,
				weeks: plan.weeks.map((week) => ({
					...week,
					sessions: week.sessions.map((session) =>
						session.id === plannedSession.id
							? {
									...session,
									status: 'completed',
									completedBy: { recordingId: 'recording', match: 'linked' }
								}
							: session
					)
				}))
			})
		);

		const audit = await repo.listAudit(plan.id);
		const review = audit.ok
			? audit.value.find((entry) => entry.kind === 'session-reviewed')
			: undefined;
		expect(review).toMatchObject({
			recordingId: 'recording',
			plannedSessionId: plannedSession.id,
			plannedMinutes: plannedSession.minutes,
			actualMinutes,
			minutesDelta: actualMinutes === null ? null : actualMinutes - plannedSession.minutes,
			plannedTss: null,
			actualTss: null,
			tssDelta: null,
			confidence: 'low'
		});
		expect(review?.explanation).toContain('missing load is not treated as zero');
		expect(review?.explanation).toContain('linked-session-completed');
		expect(
			review?.appliedRules
				.map(({ id }) => id)
				.filter((id) => id === 'session-short' || id === 'session-over')
		).toEqual(durationRules);
	}
);

it('records a matched TSS comparison and emits only once for duplicate saved events', async () => {
	const supportedInput: GeneratePlanInput = {
		...input,
		evidence: {
			asOf: '2026-01-01',
			sufficiency: 'supported',
			ftpWatts: 200,
			recentWeeklyMinutes: 300,
			recentWeeklyTss: 200,
			longestSessionMinutes: 90
		}
	};
	const supportedCatalog = memoryWorkoutCatalog([
		{ id: 'endurance', minutes: 30, intensity: 'easy', estimatedTss: 40 }
	]);
	const repo = new MemoryPlanRepository();
	const generated = await GeneratePlan(
		repo,
		supportedCatalog,
		clock,
		new EventBus()
	)(supportedInput);
	if (!generated.ok) throw Error(generated.error);
	const plannedSession = generated.value.weeks.flatMap((week) => week.sessions)[0];
	if (!plannedSession) return;
	const plannedTss = plannedSession.estimatedTss;
	expect(plannedTss).not.toBeNull();
	if (plannedTss === null) return;

	const bus = new EventBus();
	const errors = vi.fn();
	const emitted = vi.fn();
	bus.on('SessionReviewed', emitted);
	const recordings = memoryRecordingReader([{ id: 'recording', durationMinutes: 30, tss: 45 }]);
	const writes = vi.spyOn(repo, 'recordSessionReview');
	ReviewSession(repo, recordings, clock, bus, errors);
	const event = {
		id: 'recording',
		planId: generated.value.id,
		plannedSessionId: plannedSession.id
	};
	bus.emit('SessionSaved', event);
	await vi.waitFor(() => expect(emitted).toHaveBeenCalledOnce());
	bus.emit('SessionSaved', event);
	await vi.waitFor(() => expect(writes).toHaveBeenCalledTimes(2));
	expect(await writes.mock.results[1].value).toEqual(ok(false));

	expect(errors).not.toHaveBeenCalled();
	const audit = await repo.listAudit(generated.value.id);
	const reviews = audit.ok ? audit.value.filter((entry) => entry.kind === 'session-reviewed') : [];
	expect(reviews).toHaveLength(1);
	expect(await repo.get(generated.value.id)).toMatchObject({
		ok: true,
		value: { revision: generated.value.revision + 1 }
	});
	expect(reviews[0]).toMatchObject({
		plannedTss: plannedSession.estimatedTss,
		actualTss: 45,
		tssDelta: 45 - plannedTss,
		confidence: 'medium'
	});
});

it('retries interrupted adaptation on a save replay and never reapplies a committed check', async () => {
	const repo = new MemoryPlanRepository();
	const plan = await seedPlan(repo);
	const planned = plan.weeks.flatMap((week) => week.sessions)[0];
	if (!planned) throw Error('Expected a planned session.');
	const bus = new EventBus();
	const reviewed = vi.fn();
	const adapted = vi.fn();
	const failures = vi.fn();
	bus.on('SessionReviewed', reviewed);
	bus.on('PlanAdapted', adapted);
	const get = vi
		.fn(async () =>
			ok({ recordings: [], wellness: [], recordingsComplete: false, wellnessComplete: false })
		)
		.mockResolvedValueOnce(err('Recording storage unavailable.'));
	const adapt = AdaptAfterMissedSessions(repo, { get }, catalog, clock, bus);
	const afterReview = vi.fn(async (review: SessionReview) => {
		const result = await adapt({ planId: review.planId, missedSessionIds: [] }, review.id);
		if (!result.ok) failures(result.error);
	});
	ReviewSession(
		repo,
		memoryRecordingReader([{ id: 'ride', durationMinutes: 30, tss: null }]),
		clock,
		bus,
		failures,
		afterReview
	);
	const event = { id: 'ride', planId: plan.id, plannedSessionId: planned.id };
	bus.emit('SessionSaved', event);
	await vi.waitFor(() =>
		expect(failures).toHaveBeenCalledWith(expect.stringContaining('Recording storage unavailable.'))
	);
	expect(reviewed).toHaveBeenCalledOnce();
	expect(adapted).not.toHaveBeenCalled();

	bus.emit('SessionSaved', event);
	await vi.waitFor(() => expect(adapted).toHaveBeenCalledOnce());
	const afterRetry = await repo.get(plan.id);
	bus.emit('SessionSaved', event);
	await vi.waitFor(() => expect(afterReview).toHaveBeenCalledTimes(3));
	await afterReview.mock.results[2].value;

	expect(get).toHaveBeenCalledTimes(2);
	expect(reviewed).toHaveBeenCalledOnce();
	expect(adapted).toHaveBeenCalledOnce();
	expect(failures).toHaveBeenCalledOnce();
	expect(await repo.get(plan.id)).toEqual(afterRetry);
	const audit = await repo.listAudit(plan.id);
	expect(audit.ok && audit.value.map(({ kind }) => kind)).toEqual([
		'plan-generated',
		'session-reviewed',
		'plan-adapted'
	]);
});

it('recommends a calibrated run without FTP and compares only like-for-like Analysis load', async () => {
	const repo = new MemoryPlanRepository();
	const bus = new EventBus();
	const run = { sport: 'run', loadMethod: 'rTSS' } as const;
	const catalog = memoryWorkoutCatalog([
		{ ...run, id: 'easy', minutes: 20, intensity: 'easy', estimatedTss: 15 },
		{ ...run, id: 'tempo', minutes: 30, intensity: 'hard', estimatedTss: 30 }
	]);
	const generated = await GeneratePlan(
		repo,
		catalog,
		clock,
		bus
	)({
		...input,
		periodization: 'reverse-linear',
		availability: [{ weekday: 4, minutes: 30, sport: 'run' }],
		evidence: {
			...run,
			calibrated: true,
			asOf: input.startDate,
			sufficiency: 'supported',
			ftpWatts: null,
			recentWeeklyMinutes: 30,
			recentWeeklyTss: 30,
			longestSessionMinutes: 30
		}
	});
	if (!generated.ok) throw Error(generated.error);
	const decision = await GetTodaysSession(repo, clock, bus)(input.id);
	expect(decision.ok && decision.value.session).toMatchObject({ ...run, workoutId: 'tempo' });
	const recordings = memoryRecordingReader([
		{ ...run, id: 'paced', durationMinutes: 35, tss: 34 },
		{ ...run, id: 'fallback', loadMethod: 'hrTSS', durationMinutes: 35, tss: 29 },
		{ id: 'ride', durationMinutes: 35, tss: 39 }
	]);
	const errors = vi.fn();
	const reviewed = vi.fn();
	bus.on('SessionReviewed', reviewed);
	ReviewSession(repo, recordings, clock, bus, errors);
	for (const id of ['paced', 'fallback', 'ride'])
		bus.emit('SessionSaved', {
			id,
			planId: input.id,
			plannedSessionId: generated.value.weeks[0].sessions[0].id
		});
	await vi.waitFor(() => expect(reviewed).toHaveBeenCalledTimes(2));
	expect(errors).toHaveBeenCalledWith(expect.stringContaining('different sports'));
	const audit = await repo.listAudit(input.id);
	if (!audit.ok) throw Error(audit.error);
	const reviews = audit.value.filter((entry) => entry.kind === 'session-reviewed');
	expect(reviews.find((entry) => entry.recordingId === 'paced')).toMatchObject({
		...run,
		actualTss: 34,
		plannedTss: 30,
		tssDelta: 4,
		confidence: 'medium'
	});
	expect(reviews.find((entry) => entry.recordingId === 'fallback')).toMatchObject({
		sport: 'run',
		loadMethod: 'hrTSS',
		plannedLoadMethod: 'rTSS',
		actualTss: 29,
		tssDelta: null,
		confidence: 'low'
	});
});

it('ignores unplanned rides but reports incomplete association and read failures', async () => {
	const repo = new MemoryPlanRepository();
	const plan = await seedPlan(repo);
	const bus = new EventBus();
	const errors: string[] = [];
	const read = vi.fn(async () => err('offline'));
	ReviewSession(repo, { get: read }, clock, bus, (message) => errors.push(message));
	bus.emit('SessionSaved', { id: 'unplanned-recording' });
	await vi.waitFor(() => expect(read).not.toHaveBeenCalled());
	expect(errors).toHaveLength(0);

	bus.emit('SessionSaved', { id: 'recording', planId: plan.id });
	await vi.waitFor(() => expect(errors).toHaveLength(1));
	expect(errors[0]).toContain('both planId and plannedSessionId');

	const plannedSession = plan.weeks.flatMap((week) => week.sessions)[0];
	if (!plannedSession) throw Error('Expected seeded planned session');
	bus.emit('SessionSaved', {
		id: 'recording',
		planId: plan.id,
		plannedSessionId: plannedSession.id
	});
	await vi.waitFor(() => expect(errors).toHaveLength(2));
	expect(errors[1]).toContain('Cannot read saved recording recording: offline');
});

it('surfaces missing plans and invalid recording measurements without emitting a review', async () => {
	const repo = new MemoryPlanRepository();
	const plan = await seedPlan(repo);
	const plannedSession = plan.weeks.flatMap((week) => week.sessions)[0];
	if (!plannedSession) throw Error('Expected seeded planned session');
	const bus = new EventBus();
	const errors: string[] = [];
	const emitted = vi.fn();
	bus.on('SessionReviewed', emitted);
	ReviewSession(
		repo,
		memoryRecordingReader([{ id: 'recording', durationMinutes: -1, tss: null }]),
		clock,
		bus,
		(message) => errors.push(message)
	);

	bus.emit('SessionSaved', {
		id: 'recording',
		planId: 'missing-plan',
		plannedSessionId: plannedSession.id
	});
	await vi.waitFor(() => expect(errors).toHaveLength(1));
	expect(errors[0]).toContain('Plan missing-plan was not found');
	bus.emit('SessionSaved', {
		id: 'recording',
		planId: plan.id,
		plannedSessionId: plannedSession.id
	});
	await vi.waitFor(() => expect(errors).toHaveLength(2));
	expect(errors[1]).toContain('finite, non-negative measurements');
	expect(emitted).not.toHaveBeenCalled();
});

it('reviews a saved session on a goal-directed plan with an audited completion', async () => {
	const seedRepo = new MemoryPlanRepository();
	const legacy = await seedPlan(seedRepo);
	const audit = await seedRepo.listAudit(legacy.id);
	const generated = audit.ok
		? audit.value.find((entry) => entry.kind === 'plan-generated')
		: undefined;
	if (!generated || generated.kind !== 'plan-generated') throw Error('Generation audit missing');
	const goal = { ...legacy, planningMode: 'goal-directed' as const };
	const repo = new MemoryPlanRepository();
	await repo.saveGenerated(goal, generated);
	const plannedSession = goal.weeks
		.flatMap((week) => week.sessions)
		.find((item) => item.date === '2026-01-01');
	if (!plannedSession) throw Error('Planned session missing');
	const bus = new EventBus();
	const errors = vi.fn();
	const afterReview = vi.fn();
	const emitted = vi.fn();
	bus.on('SessionReviewed', emitted);
	ReviewSession(
		repo,
		memoryRecordingReader([
			{
				id: 'recording',
				sport: 'ride',
				loadMethod: 'powerTSS',
				durationMinutes: plannedSession.minutes,
				tss: null
			}
		]),
		clock,
		bus,
		errors,
		afterReview
	);
	bus.emit('SessionSaved', {
		id: 'recording',
		planId: goal.id,
		plannedSessionId: plannedSession.id
	});
	await vi.waitFor(() => expect(emitted).toHaveBeenCalled());
	expect(errors).not.toHaveBeenCalled();
	expect(afterReview).toHaveBeenCalled();
	const saved = await repo.get(goal.id);
	expect(saved.ok).toBe(true);
	if (!saved.ok || !saved.value) throw Error('plan missing');
	const session = saved.value.weeks
		.flatMap((week) => week.sessions)
		.find((item) => item.id === plannedSession.id);
	expect(session?.completedBy?.recordingId).toBe('recording');
	expect(saved.value.revision).toBe(goal.revision + 1);
});
