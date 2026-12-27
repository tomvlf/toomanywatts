// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import type {
	AdaptationEvidence,
	GeneratePlanInput,
	Plan,
	PlannedSession,
	WorkoutReference
} from '../model';
import { buildSeasonPlan } from './season-planner';
import { adaptPlan } from './adaptive';

const generatedAt = Date.parse('2026-01-01T10:00:00Z');
const at = Date.parse('2026-01-08T10:00:00Z');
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
		asOf: '2026-01-01',
		sufficiency: 'supported',
		ftpWatts: 200,
		recentWeeklyMinutes: 180,
		recentWeeklyTss: 140,
		longestSessionMinutes: 60
	}
};
const workouts: readonly WorkoutReference[] = [
	{ id: 'easy-30', minutes: 30, intensity: 'easy', estimatedTss: 20 },
	{ id: 'easy-60', minutes: 60, intensity: 'easy', estimatedTss: 40 },
	{ id: 'hard-30', minutes: 30, intensity: 'hard', estimatedTss: 35 }
];
const noEvidence: AdaptationEvidence = {
	recordings: [],
	wellness: [],
	recordingsComplete: false,
	wellnessComplete: false
};

function seedPlan(overrides: Partial<GeneratePlanInput> = {}): Plan {
	const result = buildSeasonPlan({ ...input, ...overrides }, workouts, generatedAt);
	if (!result.ok) throw Error(result.error);
	return {
		...result.value,
		weeks: result.value.weeks.map((week) => ({
			...week,
			sessions: week.sessions.map((session) =>
				session.date === '2026-01-08'
					? {
							...session,
							intensity: 'hard',
							workoutId: 'hard-30',
							minutes: 30,
							estimatedTss: 35
						}
					: session
			)
		}))
	};
}

describe('adaptive reconciliation and guardrails', () => {
	it('marks inferred misses only for open, covered, finished sessions, and a confirmation clears the mark', () => {
		const plan = seedPlan();
		const on = (p: Plan, date: string) =>
			p.weeks.flatMap((week) => week.sessions).find((session) => session.date === date)!;
		const covered: AdaptationEvidence = {
			...noEvidence,
			recordingsComplete: true,
			recordingsCompleteFrom: Date.parse('2026-01-03T00:00:00Z')
		};
		const run = (ids: string[], evidence = covered, confirmed: string[] = [], base = plan) =>
			adaptPlan({
				plan: base,
				at,
				confirmedMissedSessionIds: confirmed,
				inferredMissedSessionIds: ids,
				evidence,
				workouts
			});
		const tuesday = on(plan, '2026-01-06').id;
		const result = run([tuesday]);
		if (!result.ok) throw Error(result.error);
		expect(on(result.value.plan, '2026-01-06')).toMatchObject({
			status: 'missed',
			missedBy: 'coverage'
		});
		expect(result.value.missedSessionIds).toEqual([tuesday]);
		expect(result.value.appliedRules.map((item) => item.id)).toContain('coverage-inferred-miss');
		const confirmed = run([], covered, [tuesday], result.value.plan);
		if (!confirmed.ok) throw Error(confirmed.error);
		expect(on(confirmed.value.plan, '2026-01-06')).not.toHaveProperty('missedBy');
		expect(confirmed.value.changedSessionIds).toContain(tuesday);
		// Refusals: unknown, today or later, before the coverage start, not planned, duplicated.
		expect(run(['nope']).ok).toBe(false);
		expect(run([on(plan, '2026-01-08').id]).ok).toBe(false);
		expect(run([on(plan, '2026-01-01').id]).ok).toBe(false);
		expect(run([tuesday], noEvidence).ok).toBe(false);
		expect(run([tuesday], covered, [], result.value.plan).ok).toBe(false);
		expect(run([tuesday, tuesday]).ok).toBe(false);
		expect(run([tuesday], covered, [tuesday]).ok).toBe(false);
		const linked = run([tuesday], {
			...covered,
			recordings: [
				{
					id: 'r',
					sport: 'ride',
					recordedAt: Date.parse('2026-01-06T10:00:00Z'),
					plannedSessionId: tuesday,
					loadMethod: 'powerTSS',
					durationMinutes: 60,
					tss: 40,
					zoneMinutesTotal: null,
					z1z2Minutes: null,
					z4plusMinutes: null,
					z5plusMinutes: null,
					sessionRpe: null
				}
			]
		});
		expect(linked).toEqual({ ok: false, error: `Session ${tuesday} has a linked recording.` });
	});

	it('marks only explicitly confirmed missed sessions and records unavailable evidence instead of assuming zero', () => {
		const plan = seedPlan();
		const missed = plan.weeks
			.flatMap((week) => week.sessions)
			.find((session) => session.date === '2026-01-06');
		expect(missed).toBeDefined();
		if (!missed) return;

		const result = adaptPlan({
			plan,
			at,
			confirmedMissedSessionIds: [missed.id],
			evidence: noEvidence,
			workouts
		});
		expect(result.ok).toBe(true);
		if (!result.ok) return;

		const adaptedSession = result.value.plan.weeks
			.flatMap((week) => week.sessions)
			.find((session) => session.id === missed.id);
		expect(adaptedSession?.status).toBe('missed');
		expect(result.value.plan.revision).toBe(plan.revision + 1);
		expect(result.value.changedSessionIds).toContain(missed.id);
		expect(result.value.appliedRules.map((item) => item.id)).toContain('missed-session-no-make-up');
		expect(result.value.unavailableRules.map((item) => item.id)).toEqual(
			expect.arrayContaining([
				'guardrail-yesterday-hard-unavailable',
				'guardrail-high-zone-time-unavailable',
				'guardrail-weekly-load-spike-unavailable',
				'guardrail-soreness-unavailable',
				'guardrail-hooper-unavailable',
				'guardrail-session-rpe-unavailable'
			])
		);
		expect(result.value.plan.weeks.flatMap((week) => week.sessions)).toHaveLength(
			plan.weeks.flatMap((week) => week.sessions).length
		);
	});

	it('uses measured 48-hour zone time and same-day soreness to replace hard work with an existing easy workout', () => {
		const plan = seedPlan();
		const evidence: AdaptationEvidence = {
			recordings: [
				{
					id: 'ride',
					recordedAt: Date.parse('2026-01-07T12:00:00Z'),
					plannedSessionId: null,
					durationMinutes: 30,
					tss: 15,
					zoneMinutesTotal: 30,
					z1z2Minutes: 5,
					z4plusMinutes: 25,
					z5plusMinutes: 25,
					sessionRpe: 4
				}
			],
			wellness: [
				{
					at: Date.parse('2026-01-08T08:00:00Z'),
					sleep: 2,
					fatigue: 2,
					stress: 2,
					soreness: 6
				}
			],
			recordingsComplete: true,
			wellnessComplete: true
		};
		const result = adaptPlan({ plan, at, confirmedMissedSessionIds: [], evidence, workouts });
		expect(result.ok).toBe(true);
		if (!result.ok) return;

		const today = result.value.plan.weeks
			.flatMap((week) => week.sessions)
			.find((session) => session.date === '2026-01-08');
		expect(today).toMatchObject({
			status: 'planned',
			workoutId: 'easy-30',
			intensity: 'easy',
			minutes: 30,
			estimatedTss: 20
		});
		expect(result.value.appliedRules.map((item) => item.id)).toContain('guardrail-high-zone-time');
		expect(result.value.appliedRules.map((item) => item.id)).toContain('guardrail-soreness');
	});

	it.each([
		{ kind: 'high-zone', z5plusMinutes: 30, sessionRpe: null, complete: false },
		{ kind: 'RPE', z5plusMinutes: 0, sessionRpe: 8, complete: true }
	] as const)('eases tomorrow in a goal plan after hard $kind evidence today', (measure) => {
		const seeded = seedPlan();
		const today = seeded.weeks
			.flatMap((week) => week.sessions)
			.find((session) => session.date === '2026-01-08');
		if (!today) throw Error('today session missing');
		const plan: Plan = {
			...seeded,
			planningMode: 'goal-directed',
			dateFrame: 'local',
			timeZone: 'UTC',
			weeks: seeded.weeks.map((week) => ({
				...week,
				sessions: week.sessions.flatMap((session) =>
					session.id === today.id
						? [
								{
									...session,
									status: 'completed' as const,
									completedBy: { recordingId: 'hard-today', match: 'linked' as const }
								},
								{ ...session, id: 'tomorrow', date: '2026-01-09' }
							]
						: [session]
				)
			}))
		};
		const result = adaptPlan({
			plan,
			at,
			confirmedMissedSessionIds: [],
			evidence: {
				recordings: [
					{
						id: 'hard-today',
						recordedAt: Date.parse('2026-01-08T08:00:00Z'),
						plannedSessionId: today.id,
						durationMinutes: 60,
						tss: null,
						zoneMinutesTotal: 60,
						z1z2Minutes: 30,
						z4plusMinutes: 30,
						z5plusMinutes: measure.z5plusMinutes,
						sessionRpe: measure.sessionRpe
					}
				],
				wellness: [],
				recordingsComplete: measure.complete,
				wellnessComplete: false
			},
			workouts
		});
		expect(result.ok).toBe(true);
		if (!result.ok) return;
		const sessions = result.value.plan.weeks.flatMap((week) => week.sessions);
		expect(sessions.find((session) => session.id === today.id)).toMatchObject({
			status: 'completed',
			intensity: 'hard'
		});
		expect(sessions.find((session) => session.id === 'tomorrow')).toMatchObject({
			status: 'planned',
			intensity: 'easy'
		});
		expect(result.value.appliedRules.map((rule) => rule.id)).toEqual(
			expect.arrayContaining([
				measure.kind === 'high-zone' ? 'guardrail-high-zone-time' : 'guardrail-high-session-rpe',
				'goal-load-adaptation'
			])
		);
	});

	it("replaces today's hard work when HRV is below the athlete's own baseline", () => {
		const plan = seedPlan();
		// 53 normal mornings, then a week clearly lower.
		const morning = Array.from({ length: 60 }, (_, index) => {
			const day = new Date(Date.parse('2026-01-08T00:00:00Z') - (59 - index) * 86_400_000)
				.toISOString()
				.slice(0, 10);
			return { day, hrv: index >= 53 ? 40 : 60 + (index % 5), restingHr: 50 };
		});
		const evidence: AdaptationEvidence = { ...noEvidence, morning, morningDay: '2026-01-08' };
		const result = adaptPlan({ plan, at, confirmedMissedSessionIds: [], evidence, workouts });
		expect(result.ok).toBe(true);
		if (!result.ok) return;
		const today = result.value.plan.weeks
			.flatMap((week) => week.sessions)
			.find((session) => session.date === '2026-01-08');
		expect(today).toMatchObject({ status: 'planned', intensity: 'easy' });
		expect(result.value.appliedRules.map((item) => item.id)).toContain(
			'guardrail-hrv-below-baseline'
		);
		expect(result.value.unavailableRules.map((item) => item.id)).not.toContain(
			'guardrail-hrv-unavailable'
		);
	});

	it('reports HRV unavailable without morning readings and rejects invalid ones', () => {
		const plan = seedPlan();
		const none = adaptPlan({
			plan,
			at,
			confirmedMissedSessionIds: [],
			evidence: noEvidence,
			workouts
		});
		expect(none.ok && none.value.unavailableRules.map((item) => item.id)).toContain(
			'guardrail-hrv-unavailable'
		);
		const bad = (morning: AdaptationEvidence['morning'], morningDay = '2026-01-08') =>
			adaptPlan({
				plan,
				at,
				confirmedMissedSessionIds: [],
				evidence: { ...noEvidence, morning, morningDay },
				workouts
			});
		expect(bad([], '2026-02-01')).toEqual({
			ok: false,
			error: 'Morning evidence needs the local day it ends on, within a day of today.'
		});
		expect(bad([{ day: '2026-01-09', hrv: 50, restingHr: 50 }])).toEqual({
			ok: false,
			error: 'Morning evidence contains an invalid, repeated or future reading.'
		});
		expect(bad([{ day: '2026-01-07', hrv: -1, restingHr: null }]).ok).toBe(false);
		expect(bad([{ day: '2026-01-07', hrv: null, restingHr: 300 }]).ok).toBe(false);
		expect(
			bad([
				{ day: '2026-01-07', hrv: 50, restingHr: null },
				{ day: '2026-01-07', hrv: 51, restingHr: null }
			]).ok
		).toBe(false);
	});

	it.each([
		[1500, 0, 'ride', false, true],
		[1499, 0, 'ride', false, false],
		[900, 0, 'ride', true, false],
		[1500, -1000, 'ride', false, false],
		[1500, 0, 'run', false, true],
		[1499, 0, 'run', false, false]
	] as const)(
		'checks measured exposure (%s s, %s offset, %s, duplicate %s)',
		(seconds, offset, sport, duplicate, breach) => {
			const firstAt = at - 48 * 60 * 60 * 1000 + offset;
			const recording: AdaptationEvidence['recordings'][number] = {
				id: 'measured',
				sport,
				recordedAt: firstAt,
				plannedSessionId: null,
				durationMinutes: null,
				tss: null,
				zoneMinutesTotal: null,
				z1z2Minutes: null,
				z4plusMinutes: null,
				z5plusMinutes: null,
				sessionRpe: null,
				measuredHighZone: { seconds, firstAt, lastAt: firstAt + (seconds - 1) * 1000 }
			};
			const result = adaptPlan({
				plan: seedPlan(),
				at,
				confirmedMissedSessionIds: [],
				evidence: {
					...noEvidence,
					recordings: duplicate ? [recording, { ...recording, id: 'copy' }] : [recording]
				},
				workouts
			});
			if (!result.ok) throw Error(result.error);
			expect(result.value.appliedRules.some((item) => item.id === 'guardrail-high-zone-time')).toBe(
				breach
			);
			expect(
				result.value.unavailableRules.some(
					(item) => item.id === 'guardrail-high-zone-time-unavailable'
				)
			).toBe(!breach);
			const today = result.value.plan.weeks
				.flatMap((week) => week.sessions)
				.find((session) => session.date === '2026-01-08');
			expect(today?.intensity).toBe(breach ? 'easy' : 'hard');
		}
	);

	it.each([
		['2026-01-06T00:00:00Z', true],
		['2026-01-06T00:00:01Z', false]
	])('evaluates only windows that start inside declared coverage from %s', (from, rpeRuns) => {
		const recording: AdaptationEvidence['recordings'][number] = {
			id: 'hard-ride',
			recordedAt: Date.parse('2026-01-07T08:00:00Z'),
			plannedSessionId: null,
			durationMinutes: 60,
			tss: null,
			zoneMinutesTotal: null,
			z1z2Minutes: null,
			z4plusMinutes: null,
			z5plusMinutes: null,
			sessionRpe: 8
		};
		const result = adaptPlan({
			plan: seedPlan(),
			at,
			confirmedMissedSessionIds: [],
			evidence: {
				...noEvidence,
				recordings: [recording],
				recordingsCompleteFrom: Date.parse(from)
			},
			workouts
		});
		if (!result.ok) throw Error(result.error);
		const unavailable = result.value.unavailableRules.map((item) => item.id);
		expect(result.value.appliedRules.some((item) => item.id === 'guardrail-high-session-rpe')).toBe(
			rpeRuns
		);
		expect(unavailable.includes('guardrail-session-rpe-unavailable')).toBe(!rpeRuns);
		expect(unavailable).toContain('guardrail-training-monotony-unavailable');
		// This plan has no zone targets, so there is no mix to compare or to miss.
		expect(unavailable).not.toContain('guardrail-polarization-unavailable');
		const today = result.value.plan.weeks
			.flatMap((week) => week.sessions)
			.find((session) => session.date === '2026-01-08');
		expect(today?.intensity).toBe(rpeRuns ? 'easy' : 'hard');
	});

	it('rejects a non-finite coverage start', () => {
		const result = adaptPlan({
			plan: seedPlan(),
			at,
			confirmedMissedSessionIds: [],
			evidence: { ...noEvidence, recordingsCompleteFrom: Number.NaN },
			workouts
		});
		expect(result.ok).toBe(false);
	});

	it('marks linked recorded sessions completed and never infers a miss from absence', () => {
		const plan = seedPlan();
		const session = plan.weeks.flatMap((week) => week.sessions)[0]!;
		const evidence: AdaptationEvidence = {
			...noEvidence,
			recordingsComplete: true,
			recordings: [
				{
					id: 'saved-ride',
					recordedAt: Date.parse(`${session.date}T10:00:00Z`),
					plannedSessionId: session.id,
					durationMinutes: session.minutes - 5,
					tss: null,
					zoneMinutesTotal: null,
					z1z2Minutes: null,
					z4plusMinutes: null,
					z5plusMinutes: null,
					sessionRpe: null
				}
			]
		};
		const result = adaptPlan({ plan, at, confirmedMissedSessionIds: [], evidence, workouts });
		expect(result.ok).toBe(true);
		if (!result.ok) return;

		expect(
			result.value.plan.weeks
				.flatMap((week) => week.sessions)
				.find((item) => item.id === session.id)?.status
		).toBe('completed');
		expect(result.value.appliedRules.map((item) => item.id)).toContain('session-short');
		expect(
			result.value.plan.weeks
				.flatMap((week) => week.sessions)
				.filter((item) => item.status === 'missed')
		).toHaveLength(0);
	});

	it('applies yesterday-load and polarization triggers only from measured evidence', () => {
		const plan = seedPlan({
			polarizationTargets: { z1z2Percent: 60, z4plusPercent: 20 }
		});
		const baseRecording = {
			id: 'ride',
			recordedAt: Date.parse('2026-01-07T08:00:00Z'),
			plannedSessionId: null,
			durationMinutes: 45,
			tss: 100,
			zoneMinutesTotal: 100,
			z1z2Minutes: 40,
			z4plusMinutes: 30,
			z5plusMinutes: 0,
			sessionRpe: 4
		};
		const result = adaptPlan({
			plan,
			at,
			confirmedMissedSessionIds: [],
			evidence: {
				recordings: [baseRecording],
				wellness: [],
				recordingsComplete: true,
				wellnessComplete: false
			},
			workouts
		});
		expect(result.ok).toBe(true);
		if (!result.ok) return;
		expect(result.value.appliedRules.map((item) => item.id)).toContain('guardrail-yesterday-hard');
		expect(result.value.appliedRules.map((item) => item.id)).toContain(
			'guardrail-polarization-breach'
		);
		const today = result.value.plan.weeks
			.flatMap((week) => week.sessions)
			.find((session) => session.date === '2026-01-08');
		expect(today?.intensity).toBe('easy');
	});

	it('lowers two hard sessions for one zone-mix breach, not two more at every check', () => {
		const seeded = seedPlan();
		let position = 0;
		const plan: Plan = {
			...seeded,
			polarizationTargets: { z1z2Percent: 80, z4plusPercent: 10 },
			weeks: seeded.weeks.map((week) => ({
				...week,
				sessions: week.sessions.map((session) =>
					session.date > '2026-01-08' && position++ % 2 === 0
						? { ...session, intensity: 'hard', workoutId: 'hard-30', minutes: 30, estimatedTss: 35 }
						: session
				)
			}))
		};
		const check = (current: Plan) => {
			const result = adaptPlan({
				plan: current,
				at,
				confirmedMissedSessionIds: [],
				evidence: {
					...noEvidence,
					recordingsComplete: true,
					recordings: [
						{
							id: 'hard-mix',
							recordedAt: Date.parse('2026-01-05T12:00:00Z'),
							plannedSessionId: null,
							durationMinutes: 100,
							tss: 10,
							zoneMinutesTotal: 100,
							z1z2Minutes: 40,
							z4plusMinutes: 40,
							z5plusMinutes: 0,
							sessionRpe: null
						}
					]
				},
				workouts
			});
			if (!result.ok) throw Error(result.error);
			return result.value;
		};
		const first = check(plan);
		const second = check(first.plan);
		const lowered = (value: Plan) =>
			value.weeks
				.flatMap((week) => week.sessions)
				.filter((session) =>
					session.appliedRules.some(({ id }) => id === 'guardrail-polarization-breach')
				).length;
		expect(lowered(first.plan)).toBe(2);
		expect(lowered(second.plan)).toBe(2);
		expect(second.plan.revision).toBe(first.plan.revision);
	});

	it('reduces the next microcycle budget after a measured weekly load spike', () => {
		const plan = seedPlan();
		const nextWeek = plan.weeks.find((week) => week.startDate === '2026-01-15');
		expect(nextWeek?.targetTss).not.toBeNull();
		if (!nextWeek || nextWeek.targetTss === null) return;
		const result = adaptPlan({
			plan,
			at,
			confirmedMissedSessionIds: [],
			evidence: {
				recordings: [
					{
						id: 'high-load-ride',
						recordedAt: Date.parse('2026-01-07T08:00:00Z'),
						plannedSessionId: null,
						durationMinutes: 120,
						tss: 250,
						zoneMinutesTotal: null,
						z1z2Minutes: null,
						z4plusMinutes: null,
						z5plusMinutes: null,
						sessionRpe: null
					}
				],
				wellness: [],
				recordingsComplete: true,
				wellnessComplete: false
			},
			workouts
		});
		expect(result.ok).toBe(true);
		if (!result.ok) return;
		const spike = result.value.appliedRules.find(
			(item) => item.id === 'guardrail-weekly-load-spike'
		);
		expect(spike?.explanation).toMatch(/not an injury predictor.*Frandsen.*Impellizzeri/);
		expect(result.value.plan.weeks.find((week) => week.id === nextWeek.id)?.targetTss).toBe(
			Math.floor(nextWeek.targetTss * 0.85)
		);
	});

	it('reduces next-microcycle load when measured 14-day training monotony is high', () => {
		const plan = seedPlan();
		const nextWeek = plan.weeks.find((week) => week.startDate === '2026-01-15');
		if (!nextWeek || nextWeek.targetTss === null) return;
		const recordings = Array.from({ length: 14 }, (_, day) => ({
			id: `steady-load-${day}`,
			recordedAt: Date.parse('2025-12-25T12:00:00Z') + day * 86_400_000,
			plannedSessionId: null,
			durationMinutes: 30,
			tss: 10,
			zoneMinutesTotal: null,
			z1z2Minutes: null,
			z4plusMinutes: null,
			z5plusMinutes: null,
			sessionRpe: null
		}));
		const result = adaptPlan({
			plan,
			at,
			confirmedMissedSessionIds: [],
			evidence: {
				recordings,
				wellness: [],
				recordingsComplete: true,
				wellnessComplete: false
			},
			workouts
		});
		expect(result.ok).toBe(true);
		if (!result.ok) return;
		expect(result.value.appliedRules.map((item) => item.id)).toContain(
			'guardrail-training-monotony'
		);
		expect(result.value.plan.weeks.find((week) => week.id === nextWeek.id)?.targetTss).toBe(
			Math.floor(nextWeek.targetTss * 0.85)
		);
	});

	it('shows a high strain without making it a reason to cut the next week', () => {
		const plan = seedPlan();
		const nextWeek = plan.weeks.find((week) => week.startDate === '2026-01-15');
		if (!nextWeek || nextWeek.targetTss === null) return;
		// Alternating 300/100 TSS: monotony is exactly 2.0 (not a breach), but the
		// 1400 weekly load makes a strain of 2800.
		const recordings = Array.from({ length: 14 }, (_, day) => ({
			id: `high-volume-${day}`,
			recordedAt: Date.parse('2025-12-25T12:00:00Z') + day * 86_400_000,
			plannedSessionId: null,
			durationMinutes: 30,
			tss: day % 2 === 0 ? 300 : 100,
			zoneMinutesTotal: null,
			z1z2Minutes: null,
			z4plusMinutes: null,
			z5plusMinutes: null,
			sessionRpe: null
		}));
		const result = adaptPlan({
			plan,
			at,
			confirmedMissedSessionIds: [],
			evidence: {
				recordings,
				wellness: [],
				recordingsComplete: true,
				wellnessComplete: false
			},
			workouts
		});
		expect(result.ok).toBe(true);
		if (!result.ok) return;
		expect(result.value.appliedRules.map((item) => item.id)).toContain('training-strain');
		expect(result.value.appliedRules.map((item) => item.id)).not.toContain(
			'guardrail-training-monotony'
		);
		expect(
			result.value.appliedRules.find((item) => item.id === 'training-strain')?.explanation ?? ''
		).toContain('strain 2800 (weekly load 1400');
		// The jump over the planned week still cuts it; strain is not among the reasons.
		const cut = result.value.appliedRules.filter(
			({ id }) => id === 'guardrail-weekly-load-reduction'
		);
		expect(cut.length).toBeGreaterThan(0);
		expect(cut.every(({ explanation }) => !explanation.includes('strain'))).toBe(true);
	});

	it('leaves both Foster rules alone for varied low-volume weeks and constant tiny loads', () => {
		const varied = adaptPlan({
			plan: seedPlan(),
			at,
			confirmedMissedSessionIds: [],
			evidence: {
				recordings: Array.from({ length: 14 }, (_, day) => ({
					id: `low-volume-${day}`,
					recordedAt: Date.parse('2025-12-25T12:00:00Z') + day * 86_400_000,
					plannedSessionId: null,
					durationMinutes: 30,
					// Monotony exactly 2.0 with a 140 weekly load; strain stays far below the limit.
					tss: day % 2 === 0 ? 30 : 10,
					zoneMinutesTotal: null,
					z1z2Minutes: null,
					z4plusMinutes: null,
					z5plusMinutes: null,
					sessionRpe: null
				})),
				wellness: [],
				recordingsComplete: true,
				wellnessComplete: false
			},
			workouts
		});
		expect(varied.ok).toBe(true);
		if (varied.ok)
			expect(
				varied.value.appliedRules
					.map((item) => item.id)
					.filter((id) => id.startsWith('guardrail-training'))
			).toEqual([]);

		// Constant tiny load has no variation: the monotony breach covers it and
		// no strain ratio is invented for a zero standard deviation.
		const constant = adaptPlan({
			plan: seedPlan(),
			at,
			confirmedMissedSessionIds: [],
			evidence: {
				recordings: Array.from({ length: 14 }, (_, day) => ({
					id: `tiny-load-${day}`,
					recordedAt: Date.parse('2025-12-25T12:00:00Z') + day * 86_400_000,
					plannedSessionId: null,
					durationMinutes: 10,
					tss: 10,
					zoneMinutesTotal: null,
					z1z2Minutes: null,
					z4plusMinutes: null,
					z5plusMinutes: null,
					sessionRpe: null
				})),
				wellness: [],
				recordingsComplete: true,
				wellnessComplete: false
			},
			workouts
		});
		expect(constant.ok).toBe(true);
		if (constant.ok) {
			expect(constant.value.appliedRules.map((item) => item.id)).toContain(
				'guardrail-training-monotony'
			);
			expect(constant.value.appliedRules.map((item) => item.id)).not.toContain('training-strain');
		}
	});

	it('uses Hooper and three-day session-RPE flags without treating missing values as recovery', () => {
		const plan = seedPlan();
		const result = adaptPlan({
			plan,
			at,
			confirmedMissedSessionIds: [],
			evidence: {
				recordings: [
					{
						id: 'rpe-ride',
						recordedAt: Date.parse('2026-01-07T08:00:00Z'),
						plannedSessionId: null,
						durationMinutes: 30,
						tss: null,
						zoneMinutesTotal: null,
						z1z2Minutes: null,
						z4plusMinutes: null,
						z5plusMinutes: null,
						sessionRpe: 8
					},
					{
						id: 'rpe-ride-today',
						recordedAt: Date.parse('2026-01-08T08:00:00Z'),
						plannedSessionId: null,
						durationMinutes: 30,
						tss: null,
						zoneMinutesTotal: null,
						z1z2Minutes: null,
						z4plusMinutes: null,
						z5plusMinutes: null,
						sessionRpe: 8
					}
				],
				wellness: [
					{
						at: Date.parse('2026-01-08T08:00:00Z'),
						sleep: 5,
						fatigue: 5,
						stress: 5,
						soreness: 5
					}
				],
				recordingsComplete: true,
				wellnessComplete: true
			},
			workouts
		});
		expect(result.ok).toBe(true);
		if (!result.ok) return;
		expect(result.value.appliedRules.map((item) => item.id)).toContain('guardrail-hooper-load');
		expect(result.value.appliedRules.map((item) => item.id)).toContain(
			'guardrail-high-session-rpe'
		);
	});

	it('rejects future missed sessions and a session that is both recorded and confirmed missed', () => {
		const plan = seedPlan();
		const future = plan.weeks
			.flatMap((week) => week.sessions)
			.find((session) => session.date > '2026-01-08')!;
		expect(
			adaptPlan({
				plan,
				at,
				confirmedMissedSessionIds: [future.id],
				evidence: noEvidence,
				workouts
			})
		).toMatchObject({ ok: false, error: expect.stringContaining('Future session') });

		const completed = plan.weeks.flatMap((week) => week.sessions)[0]!;
		expect(
			adaptPlan({
				plan,
				at,
				confirmedMissedSessionIds: [completed.id],
				evidence: {
					...noEvidence,
					recordings: [
						{
							id: 'saved-ride',
							recordedAt: at,
							plannedSessionId: completed.id,
							durationMinutes: null,
							tss: null,
							zoneMinutesTotal: null,
							z1z2Minutes: null,
							z4plusMinutes: null,
							z5plusMinutes: null,
							sessionRpe: null
						}
					]
				},
				workouts
			})
		).toMatchObject({
			ok: false,
			error: expect.stringContaining('both recorded and confirmed missed')
		});
	});
});

describe('adaptive regression tests (coach plan review)', () => {
	const hardOn = (date: string): PlannedSession => ({
		id: `hard-${date}`,
		date,
		status: 'planned',
		phase: 'build',
		workoutId: 'hard-30',
		sport: 'ride',
		loadMethod: 'powerTSS',
		minutes: 30,
		intensity: 'hard',
		estimatedTss: 35,
		appliedRules: []
	});
	/** A plan whose only sessions are hard sessions on the given dates. */
	const withHardDays = (dates: string[]): Plan => {
		const base = seedPlan();
		return {
			...base,
			weeks: base.weeks.map((week) => ({
				...week,
				sessions: dates.filter((date) => date >= week.startDate && date <= week.endDate).map(hardOn)
			}))
		};
	};
	const sessionOn = (plan: Plan, date: string) =>
		plan.weeks.flatMap((week) => week.sessions).find((session) => session.date === date);

	it('keeps every second hard day in a consecutive chain instead of only the first', () => {
		// Regression: the spacing loop compared against a stale snapshot, so a chain
		// of consecutive hard days kept only day 1. Re-reading the working schedule
		// after each downgrade keeps days 1 and 3 (a legal two-day gap).
		const plan = withHardDays(['2026-01-08', '2026-01-09', '2026-01-10']);
		const result = adaptPlan({
			plan,
			at,
			confirmedMissedSessionIds: [],
			evidence: noEvidence,
			workouts
		});
		expect(result.ok).toBe(true);
		if (!result.ok) return;
		expect(sessionOn(result.value.plan, '2026-01-08')?.intensity).toBe('hard');
		expect(sessionOn(result.value.plan, '2026-01-09')?.intensity).toBe('easy');
		expect(sessionOn(result.value.plan, '2026-01-10')?.intensity).toBe('hard');
		expect(
			result.value.appliedRules.filter((item) => item.id === 'guardrail-hard-spacing')
		).toHaveLength(1);
	});

	it('leaves a hard session where the athlete put it, and names the rule', () => {
		const plan = withHardDays(['2026-01-08', '2026-01-09']);
		const moved: Plan = {
			...plan,
			weeks: plan.weeks.map((week) => ({
				...week,
				sessions: week.sessions.map((session) =>
					session.date === '2026-01-09'
						? {
								...session,
								appliedRules: [
									...session.appliedRules,
									{ id: 'athlete-move', explanation: 'The athlete moved this.' }
								]
							}
						: session
				)
			}))
		};
		const result = adaptPlan({
			plan: moved,
			at,
			confirmedMissedSessionIds: [],
			evidence: noEvidence,
			workouts
		});
		if (!result.ok) throw Error(result.error);
		expect(sessionOn(result.value.plan, '2026-01-09')).toMatchObject({
			intensity: 'hard',
			status: 'planned'
		});
		expect(result.value.changedSessionIds).toEqual([]);
		expect(
			result.value.appliedRules.filter((item) => item.id === 'guardrail-hard-spacing')
		).toEqual([
			expect.objectContaining({
				explanation: expect.stringContaining('The athlete put them there')
			})
		]);
	});

	it('counts partially overlapping high-zone spans as their union', () => {
		// Regression: dedup skipped any span starting near a counted span's end, so two
		// 15-minute spans overlapping by 5 minutes counted 15 instead of the 25-minute
		// union and the breach passed silently.
		const firstAt = at - 20 * 60 * 60 * 1000;
		const span = (start: number, id: string) => ({
			id,
			sport: 'ride',
			recordedAt: start,
			plannedSessionId: null,
			durationMinutes: null,
			tss: null,
			zoneMinutesTotal: null,
			z1z2Minutes: null,
			z4plusMinutes: null,
			z5plusMinutes: null,
			sessionRpe: null,
			measuredHighZone: { seconds: 900, firstAt: start, lastAt: start + 899 * 1000 }
		});
		const result = adaptPlan({
			plan: seedPlan(),
			at,
			confirmedMissedSessionIds: [],
			evidence: {
				...noEvidence,
				recordingsComplete: true,
				recordings: [span(firstAt, 'a'), span(firstAt + 600 * 1000, 'b')]
			},
			workouts
		});
		expect(result.ok).toBe(true);
		if (!result.ok) return;
		expect(result.value.appliedRules.map((item) => item.id)).toContain('guardrail-high-zone-time');
		expect(sessionOn(result.value.plan, '2026-01-08')?.intensity).toBe('easy');
	});

	it('does not clear the high-zone check while a recording in the window lacks zone data', () => {
		const firstAt = at - 20 * 60 * 60 * 1000;
		const result = adaptPlan({
			plan: seedPlan(),
			at,
			confirmedMissedSessionIds: [],
			evidence: {
				...noEvidence,
				recordingsComplete: true,
				recordings: [
					{
						id: 'spanned',
						sport: 'ride',
						recordedAt: firstAt,
						plannedSessionId: null,
						durationMinutes: null,
						tss: null,
						zoneMinutesTotal: null,
						z1z2Minutes: null,
						z4plusMinutes: null,
						z5plusMinutes: null,
						sessionRpe: null,
						measuredHighZone: { seconds: 600, firstAt, lastAt: firstAt + 599 * 1000 }
					},
					{
						id: 'zoneless',
						sport: 'ride',
						recordedAt: firstAt + 3600 * 1000,
						plannedSessionId: null,
						durationMinutes: 30,
						tss: null,
						zoneMinutesTotal: null,
						z1z2Minutes: null,
						z4plusMinutes: null,
						z5plusMinutes: null,
						sessionRpe: null
					}
				]
			},
			workouts
		});
		expect(result.ok).toBe(true);
		if (!result.ok) return;
		expect(result.value.unavailableRules.map((item) => item.id)).toContain(
			'guardrail-high-zone-time-unavailable'
		);
		expect(result.value.appliedRules.map((item) => item.id)).not.toContain(
			'guardrail-high-zone-time'
		);
	});

	it('reduces a later week with a known budget when the next week has none', () => {
		// Regression: only the first upcoming week was examined, so a budget-less week
		// made the reduction "unavailable" although a later week could absorb it.
		const plan = seedPlan();
		const skipped = plan.weeks.find((week) => week.startDate === '2026-01-15')!;
		const later = plan.weeks.find((week) => week.startDate === '2026-01-22')!;
		expect(later.targetTss).not.toBeNull();
		if (later.targetTss === null) return;
		const budgetLess: Plan = {
			...plan,
			weeks: plan.weeks.map((week) =>
				week.id === skipped.id
					? {
							...week,
							targetTss: null,
							sportLoads: week.sportLoads?.map((load) => ({ ...load, targetTss: null }))
						}
					: week
			)
		};
		const result = adaptPlan({
			plan: budgetLess,
			at,
			confirmedMissedSessionIds: [],
			evidence: {
				recordings: [
					{
						id: 'high-load-ride',
						recordedAt: Date.parse('2026-01-07T08:00:00Z'),
						plannedSessionId: null,
						durationMinutes: 120,
						tss: 250,
						zoneMinutesTotal: null,
						z1z2Minutes: null,
						z4plusMinutes: null,
						z5plusMinutes: null,
						sessionRpe: null
					}
				],
				wellness: [],
				recordingsComplete: true,
				wellnessComplete: false
			},
			workouts
		});
		expect(result.ok).toBe(true);
		if (!result.ok) return;
		expect(result.value.appliedRules.map((item) => item.id)).toContain(
			'guardrail-weekly-load-reduction'
		);
		expect(result.value.appliedRules.map((item) => item.id)).not.toContain(
			'guardrail-weekly-load-reduction-unavailable'
		);
		expect(result.value.plan.weeks.find((week) => week.id === later.id)?.targetTss).toBe(
			Math.floor(later.targetTss * 0.85)
		);
		expect(result.value.plan.weeks.find((week) => week.id === skipped.id)?.targetTss).toBeNull();
	});

	it('acts on a same-day soreness answer without complete wellness coverage', () => {
		const result = adaptPlan({
			plan: seedPlan(),
			at,
			confirmedMissedSessionIds: [],
			evidence: {
				...noEvidence,
				wellness: [{ at, sleep: null, fatigue: null, stress: null, soreness: 6 }]
			},
			workouts
		});
		expect(result.ok).toBe(true);
		if (!result.ok) return;
		expect(result.value.appliedRules.map((item) => item.id)).toContain('guardrail-soreness');
		expect(sessionOn(result.value.plan, '2026-01-08')?.intensity).toBe('easy');
	});

	it('matches a wellness check-in by local day when the evidence supplies one', () => {
		// The check-in's UTC day is yesterday, but its local day is today: a morning
		// check-in east of UTC must still gate today's session.
		const result = adaptPlan({
			plan: seedPlan(),
			at,
			confirmedMissedSessionIds: [],
			evidence: {
				...noEvidence,
				localDay: '2026-01-08',
				wellness: [
					{
						at: Date.parse('2026-01-07T20:00:00Z'),
						day: '2026-01-08',
						sleep: null,
						fatigue: null,
						stress: null,
						soreness: 6
					}
				]
			},
			workouts
		});
		expect(result.ok).toBe(true);
		if (!result.ok) return;
		expect(result.value.appliedRules.map((item) => item.id)).toContain('guardrail-soreness');
	});

	it('keeps an empty legacy week’s unknown load unknown instead of zero-filling it', () => {
		// A clean generated plan (no hand-edited sessions), so any revision bump would
		// come from the zero-fill itself.
		const generated = buildSeasonPlan(input, workouts, generatedAt);
		if (!generated.ok) throw Error(generated.error);
		const empty = generated.value.weeks.find((week) => week.startDate === '2026-01-15')!;
		const legacy: Plan = {
			...generated.value,
			weeks: generated.value.weeks.map((week) =>
				week.id === empty.id
					? {
							...week,
							sessions: [],
							sportLoads: undefined,
							targetTss: null,
							scheduledTss: null,
							scheduledMinutes: 0
						}
					: week
			)
		};
		const result = adaptPlan({
			plan: legacy,
			at,
			confirmedMissedSessionIds: [],
			evidence: noEvidence,
			workouts
		});
		expect(result.ok).toBe(true);
		if (!result.ok) return;
		const week = result.value.plan.weeks.find((item) => item.id === empty.id)!;
		expect(week.scheduledTss).toBeNull();
		expect(result.value.plan.revision).toBe(legacy.revision);
	});

	it('rejects a plan session with an invalid date instead of coercing it', () => {
		const plan = seedPlan();
		const broken: Plan = {
			...plan,
			weeks: plan.weeks.map((week) => ({
				...week,
				sessions: week.sessions.map((session, index) =>
					index === 0 ? { ...session, date: 'not-a-date' } : session
				)
			}))
		};
		const result = adaptPlan({
			plan: broken,
			at,
			confirmedMissedSessionIds: [],
			evidence: noEvidence,
			workouts
		});
		expect(result).toMatchObject({ ok: false, error: expect.stringContaining('invalid date') });
	});

	it('rejects an inferred miss still inside its grace period', () => {
		const plan = seedPlan();
		const tuesday = sessionOn(plan, '2026-01-06')!;
		const result = adaptPlan({
			plan,
			at: Date.parse('2026-01-07T10:00:00Z'),
			confirmedMissedSessionIds: [],
			inferredMissedSessionIds: [tuesday.id],
			evidence: {
				...noEvidence,
				recordingsComplete: true,
				recordingsCompleteFrom: Date.parse('2026-01-03T00:00:00Z')
			},
			workouts
		});
		expect(result).toMatchObject({
			ok: false,
			error: expect.stringContaining('grace period')
		});
	});

	it('rejects an inferred miss when an activity of its sport exists in the grace window', () => {
		const plan = seedPlan();
		const tuesday = sessionOn(plan, '2026-01-06')!;
		const result = adaptPlan({
			plan,
			at,
			confirmedMissedSessionIds: [],
			inferredMissedSessionIds: [tuesday.id],
			evidence: {
				...noEvidence,
				recordingsComplete: true,
				recordingsCompleteFrom: Date.parse('2026-01-03T00:00:00Z'),
				recordings: [
					{
						id: 'grace-ride',
						sport: 'ride',
						recordedAt: Date.parse('2026-01-07T10:00:00Z'),
						plannedSessionId: null,
						durationMinutes: 45,
						tss: 30,
						zoneMinutesTotal: null,
						z1z2Minutes: null,
						z4plusMinutes: null,
						z5plusMinutes: null,
						sessionRpe: null
					}
				]
			},
			workouts
		});
		expect(result).toMatchObject({
			ok: false,
			error: expect.stringContaining('activity of its sport')
		});
	});
});
