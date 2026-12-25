// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import type {
	AdaptationEvidence,
	AdaptationRecording,
	GeneratePlanInput,
	Plan,
	PlannedSession,
	WorkoutReference
} from '../model';
import { buildSeasonPlan } from './season-planner';
import { evaluateGoalWarnings } from './goal-warnings';

const DAY = 86_400_000;
const GENERATED_AT = Date.parse('2026-01-01T10:00:00Z');
const AT = Date.parse('2026-01-08T10:00:00Z');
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
	{ id: 'easy-60', minutes: 60, intensity: 'easy', estimatedTss: 40 },
	{ id: 'hard-30', minutes: 30, intensity: 'hard', estimatedTss: 35 }
];
const noEvidence: AdaptationEvidence = {
	recordings: [],
	wellness: [],
	recordingsComplete: false,
	wellnessComplete: false
};

function goalPlan(): Plan {
	const result = buildSeasonPlan(input, workouts, GENERATED_AT);
	if (!result.ok) throw Error(result.error);
	return {
		...result.value,
		planningMode: 'goal-directed',
		dateFrame: 'local',
		timeZone: 'UTC'
	};
}

function recording(
	id: string,
	recordedAt: number,
	values: Partial<AdaptationRecording> = {}
): AdaptationRecording {
	return {
		id,
		sport: 'ride',
		loadMethod: 'powerTSS',
		recordedAt,
		plannedSessionId: null,
		durationMinutes: 60,
		tss: null,
		zoneMinutesTotal: null,
		z1z2Minutes: null,
		z4plusMinutes: null,
		z5plusMinutes: null,
		sessionRpe: null,
		...values
	};
}

function rules(evidence: AdaptationEvidence, plan = goalPlan(), at = AT) {
	const result = evaluateGoalWarnings({ plan, evidence, at });
	if (!result.ok) throw Error(result.error);
	return result.value;
}

describe('goal warning evaluation', () => {
	it('reports evidence gaps without changing plan or evidence JSON and rejects legacy plans', () => {
		const plan = goalPlan();
		const evidence = structuredClone(noEvidence);
		const planBefore = JSON.stringify(plan);
		const evidenceBefore = JSON.stringify(evidence);
		const first = rules(evidence, plan);
		const second = rules(evidence, plan);
		expect(second).toEqual(first);
		expect(JSON.stringify(plan)).toBe(planBefore);
		expect(JSON.stringify(evidence)).toBe(evidenceBefore);
		expect(first.length).toBeGreaterThan(0);
		expect(first.every((warning) => warning.status === 'unavailable')).toBe(true);
		expect(first.map((warning) => warning.ruleId)).toEqual(
			expect.arrayContaining([
				'guardrail-yesterday-hard-unavailable',
				'guardrail-high-zone-time-unavailable',
				'guardrail-weekly-load-spike-unavailable',
				'guardrail-training-monotony-unavailable',
				'guardrail-soreness-unavailable',
				'guardrail-hooper-unavailable',
				'guardrail-hrv-unavailable',
				'guardrail-session-rpe-unavailable'
			])
		);
		// This plan has no zone targets, so there is no mix to compare or to miss.
		expect(first.map((warning) => warning.ruleId)).not.toContain(
			'guardrail-polarization-unavailable'
		);
		expect(first.every((warning) => warning.planRevision === plan.revision)).toBe(true);
		expect(
			evaluateGoalWarnings({
				plan: { ...plan, planningMode: 'legacy' },
				evidence,
				at: AT
			}).ok
		).toBe(false);
	});

	it('warns that the plan grows fast, from the saved rule or the weeks ahead', () => {
		const plan = goalPlan();
		const growth = (value: Plan) =>
			rules(noEvidence, value).find(({ ruleId }) => ruleId === 'goal-growth-fast');
		expect(growth(plan)).toBeUndefined();
		const saved = { id: 'goal-growth-fast', explanation: 'Grows fast: saved with the plan.' };
		expect(growth({ ...plan, appliedRules: [...(plan.appliedRules ?? []), saved] })).toMatchObject({
			status: 'warning',
			explanation: saved.explanation
		});
		const steep = {
			...plan,
			weeks: plan.weeks.map((week, index) => ({ ...week, targetMinutes: 100 + index * 40 }))
		};
		expect(growth(steep)?.explanation).toContain('weekly time');
		// Weeks that are over no longer count.
		const over = {
			...plan,
			weeks: plan.weeks.map((week, index) => ({ ...week, targetMinutes: index ? 400 : 100 }))
		};
		const later = rules(noEvidence, over, Date.parse('2026-01-20T10:00:00Z'));
		expect(later.some(({ ruleId }) => ruleId === 'goal-growth-fast')).toBe(false);
	});

	it('counts overlapping high-zone spans once and uses Z5 only as the fallback', () => {
		const firstAt = Date.parse('2026-01-07T10:00:00Z');
		const span = { seconds: 20 * 60, firstAt, lastAt: firstAt + 20 * 60 * 1000 };
		const overlapping = rules({
			...noEvidence,
			recordingsComplete: true,
			recordings: [
				recording('one', firstAt, { measuredHighZone: span }),
				recording('duplicate', firstAt, { measuredHighZone: span })
			]
		});
		expect(overlapping.some((warning) => warning.ruleId === 'guardrail-high-zone-time')).toBe(
			false
		);
		expect(
			overlapping.some((warning) => warning.ruleId === 'guardrail-high-zone-time-unavailable')
		).toBe(false);

		const fallback = rules({
			...noEvidence,
			recordingsComplete: true,
			wellnessComplete: true,
			recordings: [recording('zones', firstAt, { z5plusMinutes: 30 })],
			wellness: [
				{
					at: Date.parse('2026-01-08T08:00:00Z'),
					sleep: 5,
					fatigue: 5,
					stress: 5,
					soreness: 6
				}
			]
		});
		expect(fallback).toEqual(
			expect.arrayContaining([
				expect.objectContaining({
					ruleId: 'guardrail-high-zone-time',
					status: 'warning',
					explanation: expect.stringContaining('30 minutes above 105%')
				}),
				expect.objectContaining({ ruleId: 'guardrail-soreness', status: 'warning' }),
				expect.objectContaining({ ruleId: 'guardrail-hooper-load', status: 'warning' })
			])
		);
	});

	it('clips high-zone spans straddling the window start instead of dropping them', () => {
		// The span starts 30 minutes before the 48-hour window and runs 60 minutes:
		// only its 30 in-window minutes count, which still breaches the 25-minute limit.
		const firstAt = AT - 48 * 60 * 60 * 1000 - 30 * 60 * 1000;
		const warnings = rules({
			...noEvidence,
			recordingsComplete: true,
			recordings: [
				recording('straddler', firstAt, {
					measuredHighZone: { seconds: 3600, firstAt, lastAt: firstAt + 3600 * 1000 }
				})
			]
		});
		expect(warnings).toEqual(
			expect.arrayContaining([
				expect.objectContaining({ ruleId: 'guardrail-high-zone-time', status: 'warning' })
			])
		);
	});

	it('reports an unknown high-zone total as unavailable instead of a measured zero', () => {
		// The only recording in the window has neither a span nor Z5-Z7 minutes. That must
		// surface as unavailable, never as a passing zero.
		const inWindow = AT - 60 * 60 * 1000;
		const warnings = rules({
			...noEvidence,
			recordingsComplete: true,
			recordings: [
				recording('unknown-total', inWindow, {
					z5plusMinutes: null,
					measuredHighZone: undefined
				})
			]
		});
		expect(warnings).toEqual(
			expect.arrayContaining([
				expect.objectContaining({
					ruleId: 'guardrail-high-zone-time-unavailable',
					status: 'unavailable'
				})
			])
		);
		expect(warnings.some((warning) => warning.ruleId === 'guardrail-high-zone-time')).toBe(false);
	});

	it('rejects invalid high-zone spans instead of clearing the check', () => {
		const firstAt = Date.parse('2026-01-07T10:00:00Z');
		const result = evaluateGoalWarnings({
			plan: goalPlan(),
			at: AT,
			evidence: {
				...noEvidence,
				recordings: [
					recording('bad-span', firstAt, {
						measuredHighZone: { seconds: 0, firstAt, lastAt: firstAt }
					})
				]
			}
		});
		expect(result.ok).toBe(false);
		if (!result.ok) expect(result.error).toContain('bad-span contains invalid');
	});

	it('warns when measured polarization breaches explicit plan targets', () => {
		const plan = {
			...goalPlan(),
			polarizationTargets: { z1z2Percent: 80, z4plusPercent: 10 }
		};
		const warnings = rules(
			{
				...noEvidence,
				recordingsComplete: true,
				recordings: [
					recording('zones', Date.parse('2026-01-07T10:00:00Z'), {
						zoneMinutesTotal: 100,
						z1z2Minutes: 50,
						z4plusMinutes: 40
					})
				]
			},
			plan
		);
		expect(warnings).toEqual(
			expect.arrayContaining([
				expect.objectContaining({
					ruleId: 'guardrail-polarization-breach',
					status: 'warning'
				})
			])
		);
	});

	it('derives guardrail days in the plan timezone, not UTC', () => {
		// Pacific/Auckland (UTC+13): 2027-01-04T20:00:00Z is already the local day
		// 2027-01-05, so "yesterday" is the local day 2027-01-04 — not the UTC day
		// 2027-01-03 an UTC-midnight derivation would produce.
		const at = Date.parse('2027-01-04T20:00:00Z');
		const base = goalPlan();
		const session: PlannedSession = {
			id: 'session',
			date: '2027-01-04',
			status: 'planned',
			phase: 'base',
			sport: 'ride',
			loadMethod: 'powerTSS',
			workoutId: 'hard-30',
			minutes: 30,
			intensity: 'hard',
			estimatedTss: 100,
			appliedRules: []
		};
		const plan: Plan = {
			...base,
			timeZone: 'Pacific/Auckland',
			weeks: [
				{
					id: 'week',
					startDate: '2026-12-29',
					endDate: '2027-01-04',
					phase: 'base',
					targetMinutes: 60,
					scheduledMinutes: 30,
					targetTss: 700,
					scheduledTss: 100,
					sportLoads: [
						{
							sport: 'ride',
							loadMethod: 'powerTSS',
							targetTss: 700,
							scheduledTss: 100
						}
					],
					rampRate: 0,
					sessions: [session],
					appliedRules: []
				}
			]
		};
		const warnings = rules(
			{
				...noEvidence,
				recordingsComplete: true,
				recordings: [
					// Ridden on the local day 2027-01-04 (still UTC 2027-01-04 morning).
					recording('local-yesterday', Date.parse('2027-01-04T10:00:00Z'), { tss: 200 })
				]
			},
			plan,
			at
		);
		expect(warnings).toEqual(
			expect.arrayContaining([
				expect.objectContaining({ ruleId: 'guardrail-yesterday-hard', status: 'warning' })
			])
		);
	});

	it('warns independently for yesterday and previous-plan-week load spikes', () => {
		const base = goalPlan();
		const session: PlannedSession = {
			id: 'session',
			date: '2026-01-06',
			status: 'planned',
			phase: 'base',
			sport: 'ride',
			loadMethod: 'powerTSS',
			workoutId: 'hard-30',
			minutes: 30,
			intensity: 'hard',
			estimatedTss: 100,
			appliedRules: []
		};
		const plan: Plan = {
			...base,
			weeks: [
				{
					id: 'week',
					startDate: '2026-01-01',
					endDate: '2026-01-07',
					phase: 'base',
					targetMinutes: 60,
					scheduledMinutes: 30,
					targetTss: 700,
					scheduledTss: 100,
					sportLoads: [
						{
							sport: 'ride',
							loadMethod: 'powerTSS',
							targetTss: 700,
							scheduledTss: 100
						}
					],
					rampRate: 0,
					sessions: [session],
					appliedRules: []
				}
			]
		};
		const warnings = rules(
			{
				...noEvidence,
				recordingsComplete: true,
				recordings: [
					recording('planned-day', Date.parse('2026-01-06T10:00:00Z'), { tss: 100 }),
					recording('yesterday', Date.parse('2026-01-07T10:00:00Z'), { tss: 200 })
				]
			},
			plan
		);
		expect(warnings).toEqual(
			expect.arrayContaining([
				expect.objectContaining({ ruleId: 'guardrail-yesterday-hard', status: 'warning' }),
				expect.objectContaining({
					ruleId: 'guardrail-weekly-load-spike',
					status: 'warning'
				})
			])
		);
	});

	it('compares yesterday with the scheduled load, since goal weeks have no TSS target', () => {
		const session: PlannedSession = {
			id: 'session',
			date: '2026-01-06',
			status: 'planned',
			phase: 'base',
			sport: 'ride',
			loadMethod: 'powerTSS',
			workoutId: 'hard-30',
			minutes: 60,
			intensity: 'hard',
			estimatedTss: 210,
			appliedRules: []
		};
		const plan: Plan = {
			...goalPlan(),
			weeks: [
				{
					id: 'week',
					startDate: '2026-01-05',
					endDate: '2026-01-11',
					phase: 'base',
					targetMinutes: 60,
					scheduledMinutes: 60,
					targetTss: null,
					scheduledTss: 210,
					sportLoads: [
						{ sport: 'ride', loadMethod: 'powerTSS', targetTss: null, scheduledTss: 210 }
					],
					rampRate: 0,
					sessions: [session],
					appliedRules: []
				}
			]
		};
		// One seventh of 210 is 30 a day, so 46 is too much and 44 is not.
		const ids = (tss: number) =>
			rules(
				{
					...noEvidence,
					recordingsComplete: true,
					recordings: [recording('yesterday', Date.parse('2026-01-07T10:00:00Z'), { tss })]
				},
				plan
			).map((warning) => warning.ruleId);
		expect(ids(46)).toContain('guardrail-yesterday-hard');
		expect(ids(44)).not.toContain('guardrail-yesterday-hard');
		expect(ids(44)).not.toContain('guardrail-yesterday-hard-unavailable');
	});

	it('warns about three hard-rated days', () => {
		const warnings = rules({
			...noEvidence,
			recordingsComplete: true,
			recordings: [
				recording('one', Date.parse('2026-01-06T10:00:00Z'), { sessionRpe: 8 }),
				recording('two', Date.parse('2026-01-07T10:00:00Z'), { sessionRpe: 7 })
			]
		});
		expect(warnings).toContainEqual(
			expect.objectContaining({
				ruleId: 'guardrail-high-session-rpe',
				status: 'warning',
				explanation: expect.stringContaining('7.5')
			})
		);
	});

	it('evaluates fourteen-day monotony and strain per sport without inventing missing days', () => {
		const at = Date.parse('2026-01-15T10:00:00Z');
		const recordings = Array.from({ length: 13 }, (_, index) =>
			recording(`ride-${index}`, Date.parse('2026-01-02T10:00:00Z') + index * DAY, {
				tss: 100
			})
		);
		const warnings = rules(
			{ ...noEvidence, recordingsComplete: true, recordings },
			{ ...goalPlan(), weeks: [] },
			at
		);
		expect(warnings).toEqual(
			expect.arrayContaining([
				expect.objectContaining({
					ruleId: 'guardrail-training-monotony',
					status: 'warning',
					explanation: expect.stringContaining('ride')
				}),
				expect.objectContaining({
					ruleId: 'training-strain',
					status: 'info',
					explanation: expect.stringContaining('ride')
				})
			])
		);
	});

	it('warns when the robust HRV baseline is low', () => {
		const morning = Array.from({ length: 60 }, (_, index) => {
			const day = new Date(Date.parse('2026-01-08T00:00:00Z') - (59 - index) * DAY)
				.toISOString()
				.slice(0, 10);
			return { day, hrv: index >= 53 ? 40 : 60 + (index % 5), restingHr: 50 };
		});
		const warnings = rules({ ...noEvidence, morning, morningDay: '2026-01-08' });
		expect(warnings).toEqual(
			expect.arrayContaining([
				expect.objectContaining({
					ruleId: 'guardrail-hrv-below-baseline',
					status: 'warning'
				})
			])
		);
		expect(warnings.some((warning) => warning.ruleId === 'guardrail-hrv-unavailable')).toBe(false);
	});
});
