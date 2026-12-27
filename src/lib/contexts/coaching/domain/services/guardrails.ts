// SPDX-License-Identifier: Apache-2.0
/**
 * @file The coach's safety checks: signs that the athlete is doing too much. Each one looks at measured
 * facts, and says so when a fact is missing.
 */

import { total } from '$lib/shared-kernel/arrays';
import { sportId } from '$lib/shared-kernel/sports';
import type { AdaptationEvidence, AdaptationRecording, Plan, PlanWeek } from '../model';
import { addDays } from './dates';
import {
	HIGH_ZONE_MINUTES_LIMIT,
	SESSION_RPE_LIMIT,
	WEEKLY_LOAD_SPIKE_RATIO,
	YESTERDAY_HARD_FRACTION,
	evaluateHighZoneTime,
	evaluateHooperLoad,
	evaluateMonotony,
	evaluatePolarization,
	evaluateSoreness,
	measureStrain,
	type GuardrailEvaluation
} from './guardrail-evaluators';
import { hrvBaseline } from './hrv-baseline';
import type { PlanCalendar } from './plan-day';
import { comparable, loadSpikes } from './sport-load';

// Every rule and number here has its source and label in docs/coach-evidence.md.

/** What a breach asks of the plan: an easy today or tomorrow, a lighter next week, or an easier mix. */
export type GuardrailScope = 'today' | 'next-day' | 'next-week' | 'mix';

/**
 * One check that did not pass, or a figure that is only shown. A check without a finding ran
 * and stayed under its limit; an `info` finding has no limit and asks nothing of the plan.
 */
export type GuardrailFinding = Readonly<{
	/** How it turned out. */
	outcome: 'breach' | 'unavailable' | 'info';
	/** The rule. */
	ruleId: string;
	/** The reason in words. */
	explanation: string;
	/** What it asks of the plan. */
	scope: GuardrailScope;
	/** Tells findings of one rule apart: a period, or a sport and its period. */
	key: string;
}>;

/** 48 hours in milliseconds. */
const HOURS_48 = 48 * 60 * 60 * 1000;

/** The most recent finished plan week, which need not align with calendar weeks. */
export const lastFinishedWeek = (plan: Plan, today: string): PlanWeek | undefined =>
	[...plan.weeks]
		.filter((week) => week.endDate < today)
		.sort((a, b) => b.endDate.localeCompare(a.endDate))[0];

/** The first moment the checks look at: fourteen days back, or the last plan week's start. */
export function guardrailEvidenceFrom(plan: Plan, calendar: PlanCalendar): number {
	const fourteenDays = calendar.startOf(addDays(calendar.today, -14));
	const week = lastFinishedWeek(plan, calendar.today);
	return week ? Math.min(fourteenDays, calendar.startOf(week.startDate)) : fourteenDays;
}

/**
 * Measured minutes above threshold in the window. Spans merge into a union, so a duplicate
 * import counts shared time once, and a span across the window's edge keeps the part inside.
 * A recording without spans adds its Z5-Z7 minutes instead; one with neither leaves the
 * total incomplete, and what is known is a lower bound.
 */
export function highZoneMinutes(
	recordings: readonly AdaptationRecording[],
	from: number,
	through: number
): Readonly<{ minutes: number; complete: boolean }> {
	const spans = recordings
		.flatMap(({ measuredHighZone: zone }) =>
			zone
				? [
						{
							start: Math.max(zone.firstAt, from),
							end: Math.min(zone.firstAt + zone.seconds * 1000, through)
						}
					]
				: []
		)
		.filter((span) => span.end > span.start)
		.sort((a, b) => a.start - b.start || a.end - b.end);
	let milliseconds = 0;
	let covered = from;
	for (const { start, end } of spans) {
		milliseconds += Math.max(0, end - Math.max(start, covered));
		covered = Math.max(covered, end);
	}
	const unspanned = recordings.filter(
		(item) => item.measuredHighZone == null && item.recordedAt >= from && item.recordedAt <= through
	);
	return {
		minutes: milliseconds / 60_000 + total(unspanned.map((item) => item.z5plusMinutes ?? 0)),
		complete: unspanned.every((item) => item.z5plusMinutes !== null)
	};
}

/**
 * Run every guardrail on validated evidence, for both planning modes. Legacy adaptation acts on
 * the findings; a goal plan acts on daily load and shows its other findings as warnings. Nothing
 * here reads or changes the schedule beyond the prescriptions it compares with.
 */
export function evaluateGuardrails(input: {
	/** The plan. */
	plan: Plan;
	/** The facts about recent training. */
	evidence: AdaptationEvidence;
	/** Now, in Unix milliseconds. */
	at: number;
	/** The days in which the plan counts. */
	calendar: PlanCalendar;
}): readonly GuardrailFinding[] {
	const { plan, evidence, at, calendar } = input;
	const { today, startOf } = calendar;
	const todayStart = startOf(today);
	const findings: GuardrailFinding[] = [];
	/** Notes the outcome of one safety check. */
	const record = (
		evaluation: GuardrailEvaluation,
		scope: GuardrailScope,
		key: string,
		prefix = ''
	): void => {
		if (evaluation.outcome === 'pass') return;
		findings.push({
			outcome: evaluation.outcome,
			ruleId: evaluation.ruleId,
			explanation: `${prefix}${evaluation.explanation}`,
			scope,
			key
		});
	};
	/** Notes that a safety limit was passed. */
	const breach = (ruleId: string, explanation: string, scope: GuardrailScope, key: string): void =>
		record({ outcome: 'breach', ruleId, explanation }, scope, key);
	/** Notes that a check could not be done, because numbers are missing. */
	const unavailable = (
		ruleId: string,
		explanation: string,
		scope: GuardrailScope,
		key: string
	): void => record({ outcome: 'unavailable', ruleId, explanation }, scope, key);
	/** Recordings of every sport within inclusive bounds. */
	const between = (from: number, through: number) =>
		evidence.recordings.filter(({ recordedAt }) => recordedAt >= from && recordedAt <= through);
	// A coverage start lets windows inside it run while older windows stay unknown.
	const coveredFrom = (start: number): boolean =>
		evidence.recordingsComplete ||
		(typeof evidence.recordingsCompleteFrom === 'number' &&
			start >= evidence.recordingsCompleteFrom);

	// Yesterday's load against its original prescription. A breach in one sport protects them
	// all, and a known breach and another sport's gap can coexist.
	const yesterday = addDays(today, -1);
	const yesterdayStart = startOf(yesterday);
	const daily = loadSpikes(
		plan.weeks.find((week) => week.startDate <= yesterday && yesterday <= week.endDate),
		between(yesterdayStart, todayStart - 1),
		yesterday
	);
	if (!coveredFrom(yesterdayStart) || daily.incomplete)
		unavailable(
			'guardrail-yesterday-hard-unavailable',
			'Yesterday’s comparison needs complete recording coverage and compatible measured and planned load for each sport.',
			'today',
			'yesterday'
		);
	if (coveredFrom(yesterdayStart) && daily.breaches.length)
		breach(
			'guardrail-yesterday-hard',
			`Yesterday’s ${daily.breaches.join(', ')} exceeded ${YESTERDAY_HARD_FRACTION} times the greater of planned daily load and one seventh of the containing week's TSS target, or of its scheduled load without a target.`,
			'today',
			'yesterday'
		);

	// Today's measured load protects tomorrow without waiting for the day to end. A measured
	// breach stays valid without complete coverage: missing recordings cannot lower it.
	const todayLoad = loadSpikes(
		plan.weeks.find((week) => week.startDate <= today && today <= week.endDate),
		between(todayStart, at),
		today
	);
	if (!coveredFrom(todayStart) || todayLoad.incomplete)
		unavailable(
			'guardrail-today-hard-unavailable',
			'Today’s comparison needs compatible measured and planned load for each sport; complete coverage is needed to clear it.',
			'next-day',
			'today'
		);
	if (todayLoad.breaches.length)
		breach(
			'guardrail-today-hard',
			`Today’s recorded ${todayLoad.breaches.join(', ')} exceeded ${YESTERDAY_HARD_FRACTION} times the greater of planned daily load and one seventh of the containing week's TSS target, or of its scheduled load without a target.`,
			'next-day',
			'today'
		);

	// A rolling period ending now, not the last two calendar days. Rides count against FTP, runs
	// against hill-adjusted threshold speed. A known breach stands without full coverage.
	const last48Start = at - HOURS_48;
	const highZone = highZoneMinutes(evidence.recordings, last48Start, at);
	record(
		evaluateHighZoneTime(
			highZone.complete || highZone.minutes >= HIGH_ZONE_MINUTES_LIMIT ? highZone.minutes : null,
			coveredFrom(last48Start),
			highZone.complete
		),
		'today',
		'48h'
	);

	// Zone minutes pooled over seven completed days against the plan's own targets; a ratio of
	// totals weights long sessions correctly. A plan without targets has nothing to compare.
	const targets = plan.polarizationTargets;
	if (targets) {
		const sevenDayStart = startOf(addDays(today, -7));
		const recent = coveredFrom(sevenDayStart) ? between(sevenDayStart, todayStart - 1) : [];
		const measured = recent.every(
			(item) =>
				item.zoneMinutesTotal !== null && item.z1z2Minutes !== null && item.z4plusMinutes !== null
		);
		const minutes = measured ? total(recent.map((item) => item.zoneMinutesTotal!)) : 0;
		/** The share of training time in these zones; null when there is no time. */
		const percent = (select: (item: AdaptationRecording) => number | null) =>
			minutes > 0 ? (total(recent.map((item) => select(item)!)) / minutes) * 100 : null;
		record(
			evaluatePolarization(
				percent((item) => item.z1z2Minutes),
				percent((item) => item.z4plusMinutes),
				targets.z1z2Percent,
				targets.z4plusPercent
			),
			'mix',
			'7d'
		);
	}

	const lastWeek = lastFinishedWeek(plan, today);
	const lastWeekCovered = !!lastWeek && coveredFrom(startOf(lastWeek.startDate));
	const weekly =
		lastWeek &&
		loadSpikes(
			lastWeek,
			between(startOf(lastWeek.startDate), startOf(addDays(lastWeek.endDate, 1)) - 1)
		);
	if (!lastWeekCovered || !weekly || weekly.incomplete)
		unavailable(
			'guardrail-weekly-load-spike-unavailable',
			'Previous-plan-week comparison requires complete coverage and compatible measured and positive planned load for each sport.',
			'next-week',
			'previous-plan-week'
		);
	if (lastWeekCovered && weekly?.breaches.length)
		breach(
			'guardrail-weekly-load-spike',
			`Previous-plan-week ${weekly.breaches.join(', ')} exceeded ${WEEKLY_LOAD_SPIKE_RATIO} times planned load. This keeps training near the plan; it is not an injury predictor, since week-to-week change was not associated with running injuries (Frandsen et al. 2025) and acute:chronic ratios lack supporting evidence (Impellizzeri et al. 2020).`,
			'next-week',
			'previous-plan-week'
		);

	// Fourteen complete days, one comparable load method per sport: a change of method makes
	// the affected day unknown.
	const days = Array.from({ length: 15 }, (_, index) => startOf(addDays(today, index - 14)));
	const history = between(days[0]!, todayStart - 1);
	const sports = [...new Set(history.map((item) => sportId(item.sport)))].sort();
	if (!coveredFrom(days[0]!) || !sports.length)
		unavailable(
			'guardrail-training-monotony-unavailable',
			'Training monotony requires fourteen complete days and positive measured load.',
			'next-week',
			'14d'
		);
	else
		for (const sport of sports) {
			const records = history.filter((item) => sportId(item.sport) === sport);
			const known = records.every((item) => comparable(records[0]!, item) && item.tss !== null);
			if (!known) {
				unavailable(
					'guardrail-training-monotony-unavailable',
					`Fourteen complete calendar days of compatible ${sport} load are required to evaluate training monotony and strain.`,
					'next-week',
					`${sport}:14d`
				);
				continue;
			}
			const loads = days
				.slice(0, 14)
				.map((from, index) =>
					total(
						records
							.filter((item) => item.recordedAt >= from && item.recordedAt < days[index + 1]!)
							.map((item) => item.tss!)
					)
				);
			const monotony = evaluateMonotony(loads);
			record(monotony, 'next-week', `${sport}:monotony`, `${sport}: `);
			const measured = measureStrain(loads);
			if (measured)
				findings.push({
					outcome: 'info',
					ruleId: 'training-strain',
					explanation: `${sport}: strain ${Math.round(measured.strain)} (weekly load ${Math.round(measured.weeklyLoad)} × monotony ${measured.monotony.toFixed(2)}) over the prior 14 days. It changes nothing.`,
					scope: 'next-week',
					key: `${sport}:strain`
				});
		}

	// Both wellness checks read the latest check-in of the athlete's local day; without local
	// days in the evidence the plan's own day decides. Soreness alone is usable.
	const checkIn = evidence.wellness
		.filter((item) =>
			evidence.localDay !== undefined && item.day !== undefined
				? item.day === evidence.localDay
				: calendar.dayOf(item.at) === today
		)
		.sort((a, b) => b.at - a.at)[0];
	record(evaluateSoreness(checkIn?.soreness ?? null), 'today', 'today');
	record(
		evaluateHooperLoad(
			checkIn?.sleep ?? null,
			checkIn?.fatigue ?? null,
			checkIn?.stress ?? null,
			checkIn?.soreness ?? null
		),
		'today',
		'today'
	);

	// The 7-day ln rMSSD mean against the athlete's own 60 days. Resting heart rate travels
	// with the readings but no rule acts on it.
	const hrv = hrvBaseline(evidence.morning ?? [], evidence.morningDay ?? today);
	if (hrv.status === 'unavailable')
		unavailable('guardrail-hrv-unavailable', hrv.reason, 'today', 'today');
	else if (hrv.status === 'low')
		breach(
			'guardrail-hrv-below-baseline',
			`The 7-day mean ln rMSSD (${hrv.recent.toFixed(2)}) is more than half a robust standard deviation below the ${hrv.readings}-reading 60-day median (${hrv.median.toFixed(2)} ± ${hrv.robustSd.toFixed(2)}, MAD-based).`,
			'today',
			'today'
		);

	// Unlike the completed-day windows, session RPE includes today and the two days before.
	// Each recording has equal weight regardless of duration.
	const threeDayStart = startOf(addDays(today, -2));
	const rated = between(threeDayStart, at);
	if (
		!coveredFrom(threeDayStart) ||
		!rated.length ||
		rated.some((item) => item.sessionRpe === null)
	)
		unavailable(
			'guardrail-session-rpe-unavailable',
			'Three-day mean session-RPE requires complete recording coverage and a measured RPE for every recording in the period.',
			'today',
			'3d'
		);
	else {
		const mean = total(rated.map((item) => item.sessionRpe!)) / rated.length;
		if (mean >= SESSION_RPE_LIMIT)
			breach(
				'guardrail-high-session-rpe',
				`Three-day mean session-RPE is ${mean.toFixed(1)} (at least ${SESSION_RPE_LIMIT}).`,
				'today',
				'3d'
			);
	}

	return findings;
}
