// SPDX-License-Identifier: Apache-2.0
import { expect, it, vi } from 'vitest';
import { EventBus } from '$lib/shared-kernel/events';
import { fixedClock } from '$lib/shared-kernel/types';
import {
	MemoryPlanRepository,
	memoryDoneActivityReader,
	memoryRecordingReader,
	memoryWorkoutCatalog
} from '../../domain/memory';
import type { DoneActivity, GeneratePlanInput, Plan, RecordingSummary } from '../../domain/model';
import { reviewedSessionIds } from '../../domain/services/review-history';
import { GeneratePlan } from './GeneratePlan';
import { MatchActivitiesToPlan } from './MatchActivitiesToPlan';
import { RemoveDeletedActivity } from './RemoveDeletedActivity';
import { UnlinkSessionMatch } from './UnlinkSessionMatch';

const input: GeneratePlanInput = {
	id: 'plan',
	startDate: '2026-01-01',
	goal: { id: 'goal', name: 'Fondo', date: '2026-03-01', priority: 'A' },
	availability: [
		{ weekday: 4, minutes: 60 },
		{ weekday: 6, minutes: 60 }
	],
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
const clock = fixedClock(Date.parse('2026-01-04T10:00:00Z'));

const activity = (id: string, day: string, minutes: number): DoneActivity => ({
	id,
	sport: 'ride',
	day,
	durationMinutes: minutes,
	tss: 40,
	simulated: false,
	name: null
});
const summary = (
	id: string,
	minutes: number,
	over: Partial<RecordingSummary> = {}
): RecordingSummary => ({
	id,
	sport: 'ride',
	loadMethod: 'powerTSS',
	durationMinutes: minutes,
	tss: 40,
	...over
});

async function setup(done: DoneActivity[], summaries: RecordingSummary[]) {
	const repo = new MemoryPlanRepository();
	const generated = await GeneratePlan(
		repo,
		catalog,
		fixedClock(Date.parse('2026-01-01T08:00:00Z')),
		new EventBus()
	)(input);
	if (!generated.ok) throw Error(generated.error);
	const bus = new EventBus();
	const reviewed = vi.fn();
	bus.on('SessionReviewed', reviewed);
	const match = MatchActivitiesToPlan(
		repo,
		memoryDoneActivityReader(done),
		memoryRecordingReader(summaries),
		clock,
		bus
	);
	return { repo, match, reviewed, bus, plan: generated.value };
}
const sessionOn = (plan: Plan, date: string) =>
	plan.weeks.flatMap((week) => week.sessions).find((session) => session.date === date)!;

it('closes the session of the day with an imported activity, once, with its rule in the audit', async () => {
	const { repo, match, reviewed, plan } = await setup(
		[activity('import-1', '2026-01-01', 35), activity('other-day', '2026-01-02', 30)],
		[summary('import-1', 35), summary('other-day', 30)]
	);
	const result = await match('plan');
	if (!result.ok) throw Error(result.error);
	expect(result.value).toHaveLength(1);
	expect(result.value[0].appliedRules.map((rule) => rule.id)).toEqual([
		'date-sport-match',
		'duration-review',
		'load-review',
		'session-over',
		'matched-session-completed'
	]);
	const saved = await repo.get('plan');
	const session = sessionOn(saved.ok ? saved.value! : plan, '2026-01-01');
	expect(session).toMatchObject({
		status: 'completed',
		completedBy: { recordingId: 'import-1', match: 'same-day' }
	});
	expect(reviewed).toHaveBeenCalledTimes(1);
	// A second run finds nothing new.
	expect(await match('plan')).toEqual({ ok: true, value: [] });
});

it('leaves an activity the cockpit linked to its own review', async () => {
	const { match } = await setup(
		[activity('cockpit', '2026-01-01', 30)],
		[summary('cockpit', 30, { plannedSessionId: 'some-session' })]
	);
	expect(await match('plan')).toEqual({ ok: true, value: [] });
});

it('undoes a wrong pair, never pairs it again, and refuses to undo anything else', async () => {
	const { repo, match, bus } = await setup(
		[activity('import-1', '2026-01-01', 35)],
		[summary('import-1', 35)]
	);
	await match('plan');
	const read = await repo.get('plan');
	const id = sessionOn(read.ok ? read.value! : (null as never), '2026-01-01').id;
	const adapted = vi.fn();
	bus.on('PlanAdapted', adapted);
	const unlink = UnlinkSessionMatch(repo, clock, bus);
	const undone = await unlink('plan', id);
	if (!undone.ok) throw Error(undone.error);
	expect(sessionOn(undone.value, '2026-01-01')).not.toHaveProperty('completedBy');
	expect(sessionOn(undone.value, '2026-01-01').status).toBe('planned');
	expect(undone.value.rejectedMatches).toEqual([{ plannedSessionId: id, recordingId: 'import-1' }]);
	expect(adapted).toHaveBeenCalledTimes(1);
	expect(await match('plan')).toEqual({ ok: true, value: [] });
	expect((await unlink('plan', id)).ok).toBe(false);
	expect((await unlink('plan', 'nope')).ok).toBe(false);
	expect((await unlink('missing-plan', id)).ok).toBe(false);
});

it('reopens sessions completed by a deleted activity and invalidates their old reviews', async () => {
	const { repo, match, bus, plan } = await setup(
		[activity('import-1', '2026-01-01', 35)],
		[summary('import-1', 35)]
	);
	await match('plan');
	const completed = await repo.get('plan');
	if (!completed.ok || !completed.value) throw Error('plan missing');
	const session = sessionOn(completed.value, '2026-01-01');
	const before = await repo.listAudit('plan');
	const review = before.ok
		? before.value.find((entry) => entry.kind === 'session-reviewed')
		: undefined;
	if (!review || review.kind !== 'session-reviewed') throw Error('review missing');
	const adapted = vi.fn();
	bus.on('PlanAdapted', adapted);
	const remove = RemoveDeletedActivity(repo, clock, bus);
	const trigger = { id: 'delete-1', explanation: 'The athlete deleted the activity.' };

	expect(await remove('plan', 'import-1', trigger)).toEqual({ ok: true, value: true });
	const saved = await repo.get('plan');
	if (!saved.ok || !saved.value) throw Error('plan missing');
	expect(saved.value.revision).toBe(plan.revision + 2);
	expect(sessionOn(saved.value, '2026-01-01')).toMatchObject({ status: 'planned' });
	expect(sessionOn(saved.value, '2026-01-01')).not.toHaveProperty('completedBy');
	const audit = await repo.listAudit('plan');
	if (!audit.ok) throw Error(audit.error);
	const deletion = audit.value.find(
		(entry) => entry.kind === 'plan-adapted' && entry.appliedRules[0]?.id === 'activity-deleted'
	);
	expect(deletion).toMatchObject({
		kind: 'plan-adapted',
		changedSessionIds: [session.id],
		invalidatedReviewIds: [review.id]
	});
	expect(reviewedSessionIds(audit.value).has(session.id)).toBe(false);
	expect(adapted).toHaveBeenCalledTimes(1);
	expect(await remove('plan', 'import-1', trigger)).toEqual({ ok: true, value: false });
	expect(await remove('plan', 'another-activity', trigger)).toEqual({ ok: true, value: false });
	expect((await remove('missing', 'import-1', trigger)).ok).toBe(false);
});

it('invalidates a deleted activity review even when its session was already reopened', async () => {
	const { repo, match, bus } = await setup(
		[activity('import-1', '2026-01-01', 35)],
		[summary('import-1', 35)]
	);
	await match('plan');
	const completed = await repo.get('plan');
	if (!completed.ok || !completed.value) throw Error('plan missing');
	const session = sessionOn(completed.value, '2026-01-01');
	await UnlinkSessionMatch(repo, clock, bus)('plan', session.id);
	const before = await repo.listAudit('plan');
	const review = before.ok
		? before.value.find((entry) => entry.kind === 'session-reviewed')
		: undefined;
	if (!review) throw Error('review missing');

	expect(
		await RemoveDeletedActivity(repo, clock, bus)('plan', 'import-1', {
			id: 'delete-after-unlink',
			explanation: 'The athlete deleted the activity.'
		})
	).toEqual({ ok: true, value: true });
	const audit = await repo.listAudit('plan');
	if (!audit.ok) throw Error(audit.error);
	expect(
		audit.value.find(
			(entry) => entry.kind === 'plan-adapted' && entry.appliedRules[0]?.id === 'activity-deleted'
		)
	).toMatchObject({ changedSessionIds: [], invalidatedReviewIds: [review.id] });
	expect(reviewedSessionIds(audit.value).has(session.id)).toBe(false);
});

it('reports unreadable plans and activities instead of matching nothing', async () => {
	const { repo } = await setup([], []);
	const failing = MatchActivitiesToPlan(
		repo,
		memoryDoneActivityReader({ error: 'blocked' }),
		memoryRecordingReader([]),
		clock,
		new EventBus()
	);
	expect(await failing('plan')).toEqual({ ok: false, error: 'blocked' });
	expect((await failing('missing')).ok).toBe(false);
});

it('matches activities to sessions on a goal-directed plan', async () => {
	const { repo: legacyRepo, plan: legacy } = await setup([], []);
	const audit = await legacyRepo.listAudit(legacy.id);
	const generated = audit.ok
		? audit.value.find((entry) => entry.kind === 'plan-generated')
		: undefined;
	if (!generated || generated.kind !== 'plan-generated') throw Error('Generation audit missing');
	const goal = { ...legacy, planningMode: 'goal-directed' as const };
	const repo = new MemoryPlanRepository();
	await repo.saveGenerated(goal, generated);
	const session = goal.weeks.flatMap((week) => week.sessions)[0];
	if (!session) throw Error('session missing');
	const reviewed = vi.fn();
	const bus = new EventBus();
	bus.on('SessionReviewed', reviewed);
	const match = MatchActivitiesToPlan(
		repo,
		memoryDoneActivityReader([activity('act', session.date, session.minutes)]),
		memoryRecordingReader([summary('act', session.minutes)]),
		clock,
		bus
	);
	const result = await match(goal.id);
	expect(result.ok).toBe(true);
	if (!result.ok) return;
	expect(result.value).toHaveLength(1);
	expect(reviewed).toHaveBeenCalled();
	const saved = await repo.get(goal.id);
	expect(saved.ok).toBe(true);
	if (!saved.ok || !saved.value) throw Error('plan missing');
	const savedSession = saved.value.weeks
		.flatMap((week) => week.sessions)
		.find((item) => item.id === session.id);
	expect(savedSession?.completedBy?.recordingId).toBe('act');
});
