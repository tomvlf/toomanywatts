// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import { EventBus } from '$lib/shared-kernel/events';
import { err, fixedClock } from '$lib/shared-kernel/types';
import {
	MemoryPlanRepository,
	memoryAdaptationEvidenceReader,
	memoryDoneActivityReader,
	memoryRecordingReader,
	memoryWorkoutCatalog
} from '../../domain/memory';
import type { AdaptationEvidence, GeneratePlanInput, Plan } from '../../domain/model';
import { AdaptAfterMissedSessions } from './AdaptAfterMissedSessions';
import { GeneratePlan } from './GeneratePlan';
import { InferMissedSessions } from './InferMissedSessions';
import { MatchActivitiesToPlan } from './MatchActivitiesToPlan';

// 2026-01-01 is a Thursday; sessions fall on Thursday 1 and Saturday 3 January.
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
const coverage = (since: number | null): AdaptationEvidence => ({
	recordings: [],
	wellness: [],
	recordingsComplete: since !== null,
	recordingsCompleteFrom: since,
	wellnessComplete: true
});

async function setup(
	since: number | null,
	now = '2026-01-04T10:00:00Z',
	extra: Partial<AdaptationEvidence> = {}
) {
	const repo = new MemoryPlanRepository();
	const generated = await GeneratePlan(
		repo,
		catalog,
		fixedClock(Date.parse('2026-01-01T08:00:00Z')),
		new EventBus()
	)(input);
	if (!generated.ok) throw Error(generated.error);
	const clock = fixedClock(Date.parse(now));
	const evidence = memoryAdaptationEvidenceReader({ ...coverage(since), ...extra });
	const bus = new EventBus();
	const adapt = AdaptAfterMissedSessions(repo, evidence, catalog, clock, bus);
	const infer = InferMissedSessions(repo, evidence, adapt, clock);
	return { repo, adapt, infer, clock, bus };
}
const sessions = async (repo: MemoryPlanRepository): Promise<Plan['weeks'][number]['sessions']> => {
	const read = await repo.get('plan');
	if (!read.ok || !read.value) throw Error('no plan');
	return read.value.weeks.flatMap((week) => week.sessions).filter((s) => s.date < '2026-01-04');
};

it('changes nothing without a coverage statement', async () => {
	const { repo, infer } = await setup(null);
	expect(await infer('plan')).toEqual({ ok: true, value: null });
	expect((await sessions(repo)).map((s) => s.status)).toEqual(['planned', 'planned']);
});

it('marks a covered session missed once the day after it has ended, once', async () => {
	const { repo, infer } = await setup(Date.parse('2026-01-01T00:00:00Z'));
	const result = await infer('plan');
	if (!result.ok || !result.value) throw Error('expected an adaptation');
	expect(result.value.audit.appliedRules.map((rule) => rule.id)).toContain(
		'coverage-inferred-miss'
	);
	const [thursday, saturday] = await sessions(repo);
	expect(thursday).toMatchObject({ status: 'missed', missedBy: 'coverage' });
	// Saturday's next day has not ended yet: a late import still has time.
	expect(saturday.status).toBe('planned');
	expect(await infer('plan')).toEqual({ ok: true, value: null });
});

it('leaves sessions before the coverage start alone', async () => {
	const { repo, infer } = await setup(Date.parse('2026-01-02T00:00:00Z'), '2026-01-10T10:00:00Z');
	const result = await infer('plan');
	if (!result.ok || !result.value) throw Error('expected an adaptation');
	const [thursday, saturday] = await sessions(repo);
	expect(thursday.status).toBe('planned');
	expect(saturday).toMatchObject({ status: 'missed', missedBy: 'coverage' });
});

it('lets a later activity complete an inferred miss, never a confirmed one', async () => {
	const { repo, adapt, infer, clock, bus } = await setup(Date.parse('2026-01-01T00:00:00Z'), '2026-01-06T10:00:00Z');
	const [thursday, saturday] = await sessions(repo);
	// The athlete confirms Saturday; the coach infers Thursday.
	const confirmed = await adapt({ planId: 'plan', missedSessionIds: [saturday.id] });
	if (!confirmed.ok) throw Error(confirmed.error);
	await infer('plan');
	expect((await sessions(repo)).map((s) => [s.status, s.missedBy])).toEqual([
		['missed', 'coverage'],
		['missed', undefined]
	]);
	const done = (id: string, day: string) => ({
		id,
		sport: 'ride' as const,
		day,
		durationMinutes: 60,
		tss: 40,
		simulated: false,
		name: null
	});
	const match = MatchActivitiesToPlan(
		repo,
		memoryDoneActivityReader([done('late-thu', '2026-01-01'), done('late-sat', '2026-01-03')]),
		memoryRecordingReader(
			['late-thu', 'late-sat'].map((id) => ({
				id,
				sport: 'ride',
				loadMethod: 'powerTSS',
				durationMinutes: 60,
				tss: 40
			}))
		),
		clock,
		bus
	);
	const matched = await match('plan');
	if (!matched.ok) throw Error(matched.error);
	expect(matched.value.map((review) => review.plannedSessionId)).toEqual([thursday.id]);
	expect(matched.value[0].appliedRules.map((rule) => rule.id)).toContain('inferred-miss-completed');
	const [after, kept] = await sessions(repo);
	expect(after.status).toBe('completed');
	expect(after).not.toHaveProperty('missedBy');
	expect(kept.status).toBe('missed');
});

it('reports unreadable plans and coverage instead of inferring', async () => {
	const { repo, adapt, clock } = await setup(Date.parse('2026-01-01T00:00:00Z'));
	const broken = InferMissedSessions(repo, { get: async () => err('disk') }, adapt, clock);
	expect(await broken('plan')).toEqual({
		ok: false,
		error: 'Cannot read your recording coverage: disk'
	});
	expect((await broken('nope')).ok).toBe(false);
	const badClock = InferMissedSessions(
		repo,
		{ get: async () => err('x') },
		adapt,
		fixedClock(NaN)
	);
	expect((await badClock('plan')).ok).toBe(false);
});

it('infers from the first whole UTC day of a mid-day coverage statement', async () => {
	// Regression: the use case computed covered days in the local frame while adaptPlan
	// validated in UTC, so for non-UTC athletes the whole run errored out with
	// "before your recordings are complete". Both now use the plan's UTC calendar.
	const { repo, infer } = await setup(
		Date.parse('2026-01-01T12:00:00Z'),
		'2026-01-06T10:00:00Z'
	);
	const result = await infer('plan');
	if (!result.ok || !result.value) throw Error('expected an adaptation');
	const [thursday, saturday] = await sessions(repo);
	// The statement was made mid-day on the 1st, so coverage starts on the 2nd (UTC).
	expect(thursday.status).toBe('planned');
	expect(saturday).toMatchObject({ status: 'missed', missedBy: 'coverage' });
});

it('does not infer a miss when an activity of the sport exists in the grace window', async () => {
	// Regression: inference never checked for activities, so an unlinked same-sport
	// recording on the session's own day still ended in a false miss.
	const { repo, infer } = await setup(
		Date.parse('2026-01-01T00:00:00Z'),
		'2026-01-06T10:00:00Z',
		{
			recordings: [
				{
					id: 'late-ride',
					sport: 'ride',
					recordedAt: Date.parse('2026-01-01T18:00:00Z'),
					plannedSessionId: null,
					durationMinutes: 60,
					tss: 40,
					zoneMinutesTotal: null,
					z1z2Minutes: null,
					z4plusMinutes: null,
					z5plusMinutes: null,
					sessionRpe: null
				}
			]
		}
	);
	const result = await infer('plan');
	if (!result.ok || !result.value) throw Error('expected an adaptation');
	const [thursday, saturday] = await sessions(repo);
	// Thursday's own day has a ride: not missed. Saturday has none: missed.
	expect(thursday.status).toBe('planned');
	expect(saturday).toMatchObject({ status: 'missed', missedBy: 'coverage' });
	expect(result.value.audit.missedSessionIds).toEqual([saturday.id]);
});

it('rejects a non-finite coverage start instead of inferring from a garbage day', async () => {
	const { repo, adapt, clock } = await setup(Date.parse('2026-01-01T00:00:00Z'));
	const broken = InferMissedSessions(
		repo,
		memoryAdaptationEvidenceReader({ ...coverage(NaN) }),
		adapt,
		clock
	);
	expect(await broken('plan')).toEqual({
		ok: false,
		error: 'The recording coverage start is not a valid time.'
	});
});
