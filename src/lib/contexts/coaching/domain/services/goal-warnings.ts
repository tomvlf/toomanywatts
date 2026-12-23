// SPDX-License-Identifier: Apache-2.0
import { err, ok, type Result } from '$lib/shared-kernel/types';
import { sportId } from '$lib/shared-kernel/sports';
import { epochToCalendarDay, validateTimeZone } from '$lib/shared-kernel/calendar-core';
import type { GuardrailWarning } from '../goal-model';
import type { AdaptationEvidence, AdaptationRecording, Plan } from '../model';
import { addDays, dateTimestamp } from './dates';
import {
	HIGH_ZONE_MINUTES_LIMIT,
	WEEKLY_LOAD_SPIKE_RATIO,
	YESTERDAY_HARD_FRACTION,
	evaluateHighZoneTime,
	evaluateHooperLoad,
	evaluateHrvBelowBaseline,
	evaluateMonotony,
	evaluatePolarization,
	evaluateSoreness,
	evaluateStrain,
	type GuardrailEvaluation
} from './guardrail-evaluators';
import { hrvBaseline } from './hrv-baseline';
import { comparable, loadSpikes } from './sport-load';

const DAY = 86_400_000;

/** Pure warning evaluation. The saved plan and the evidence are never changed. */
export type GoalWarningsInput = Readonly<{
	plan: Plan;
	evidence: AdaptationEvidence;
	at: number;
}>;

const total = (values: readonly number[]): number =>
	values.reduce((sum, value) => sum + value, 0);

/** Sum an inclusive window; any missing measurement makes the whole sum unavailable. */
function sumRecordings(
	recordings: readonly AdaptationRecording[],
	from: number,
	through: number,
	select: (recording: AdaptationRecording) => number | null
): number | null {
	const selected = recordings.filter(
		(recording) => recording.recordedAt >= from && recording.recordedAt <= through
	);
	if (selected.some((recording) => select(recording) === null)) return null;
	return total(selected.map((recording) => select(recording)!));
}

/** Reject malformed spans instead of letting an invalid measurement clear the check. */
function validHighZone(recording: AdaptationRecording): boolean {
	const zone = recording.measuredHighZone;
	if (zone === undefined) return true;
	return (
		!!zone &&
		Number.isSafeInteger(zone.seconds) &&
		zone.seconds > 0 &&
		Number.isFinite(zone.firstAt) &&
		Number.isFinite(zone.lastAt) &&
		zone.firstAt >= recording.recordedAt &&
		zone.lastAt - zone.firstAt >= (zone.seconds - 1) * 1000
	);
}

/**
 * Evaluate the existing guardrails without proposing a revision. Passing checks are
 * omitted; breaches become warnings and evidence gaps remain explicitly unavailable.
 */
export function evaluateGoalWarnings(input: GoalWarningsInput): Result<readonly GuardrailWarning[]> {
	const { plan, evidence, at } = input;
	if (plan.planningMode !== 'goal-directed')
		return err('Goal warnings require a goal-directed plan.');
	if (!Number.isFinite(at) || !Number.isFinite(new Date(at).getTime()))
		return err('Goal warnings require a valid clock timestamp.');
	if (
		!Array.isArray(evidence.recordings) ||
		!Array.isArray(evidence.wellness) ||
		typeof evidence.recordingsComplete !== 'boolean' ||
		typeof evidence.wellnessComplete !== 'boolean'
	)
		return err('Goal warning evidence needs recording and wellness arrays with explicit coverage.');
	for (const recording of evidence.recordings) {
		if (!recording || !Number.isFinite(recording.recordedAt) || recording.recordedAt > at)
			return err('Goal warning evidence contains an invalid recording timestamp.');
		if (!validHighZone(recording))
			return err(`Recording ${recording.id} contains invalid high-zone measurements.`);
	}

	// Goal plans store the athlete's local days (dateFrame 'local'); derive the
	// day in the plan's timezone, never a UTC day.
	const zone = validateTimeZone(plan.timeZone ?? 'UTC');
	if (!zone.ok) return err(`Goal warnings require a valid plan timezone: ${zone.error}`);
	const today = epochToCalendarDay(at, zone.timeZone);
	const todayStart = dateTimestamp(today);
	if (todayStart === null) return err('Goal warnings require a valid calendar day.');
	const warnings: GuardrailWarning[] = [];
	const record = (evaluation: GuardrailEvaluation, scope = '', explanation?: string): void => {
		if (evaluation.outcome === 'pass') return;
		warnings.push({
			id: [plan.id, plan.revision, evaluation.ruleId, scope].filter(Boolean).join(':'),
			ruleId: evaluation.ruleId,
			status: evaluation.outcome === 'breach' ? 'warning' : 'unavailable',
			explanation: explanation ?? evaluation.explanation,
			planId: plan.id,
			planRevision: plan.revision
		});
	};
	const unavailable = (ruleId: string, explanation: string, scope = ''): void =>
		record({ outcome: 'unavailable', ruleId, explanation }, scope);
	const warning = (ruleId: string, explanation: string, scope = ''): void =>
		record({ outcome: 'breach', ruleId, explanation }, scope);
	const recordingWindow = (from: number, through: number) =>
		evidence.recordings.filter(
			(recording) => recording.recordedAt >= from && recording.recordedAt <= through
		);
	const coveredFrom = (start: number | null): boolean =>
		start !== null &&
		(evidence.recordingsComplete ||
			(typeof evidence.recordingsCompleteFrom === 'number' &&
				start >= evidence.recordingsCompleteFrom));

	// Yesterday's measured load against the original prescription, per compatible sport.
	const yesterday = addDays(today, -1);
	const yesterdayStart = dateTimestamp(yesterday)!;
	const yesterdayWeek = plan.weeks.find(
		(week) => week.startDate <= yesterday && yesterday <= week.endDate
	);
	const daily = loadSpikes(
		yesterdayWeek,
		recordingWindow(yesterdayStart, todayStart - 1),
		yesterday
	);
	const yesterdayCovered = coveredFrom(yesterdayStart);
	if (!yesterdayCovered || daily.incomplete)
		unavailable(
			'guardrail-yesterday-hard-unavailable',
			'Yesterday’s comparison needs complete recording coverage and compatible measured and planned load for each sport.',
			'yesterday'
		);
	if (yesterdayCovered)
		for (const breach of daily.breaches)
			warning(
				'guardrail-yesterday-hard',
				`Yesterday’s ${breach} exceeded ${YESTERDAY_HARD_FRACTION} times the greater of planned daily load and one seventh of the containing week's TSS target.`,
				`yesterday:${breach}`
			);

	// High-zone spans are merged into a union so duplicate imports count shared time once.
	// Spans straddling the window edges are clipped to the window, keeping their
	// in-window part instead of dropping the whole span.
	const last48Start = at - 48 * 60 * 60 * 1000;
	const measuredSpans = evidence.recordings
		.flatMap((recording) => {
			const zone = recording.measuredHighZone;
			return zone &&
				Number.isSafeInteger(zone.seconds) &&
				zone.seconds > 0 &&
				Number.isFinite(zone.firstAt) &&
				Number.isFinite(zone.lastAt)
				? [zone]
				: [];
		})
		.map((zone) => ({
			start: Math.max(zone.firstAt, last48Start),
			end: Math.min(zone.firstAt + zone.seconds * 1000, at)
		}))
		.filter((span) => span.end > span.start)
		.sort((a, b) => a.start - b.start || a.end - b.end);
	let measuredSeconds = 0;
	let openStart = 0;
	let openEnd = 0;
	let open = false;
	for (const span of measuredSpans) {
		if (!open || span.start > openEnd) {
			if (open) measuredSeconds += (openEnd - openStart) / 1000;
			openStart = span.start;
			openEnd = span.end;
			open = true;
		} else if (span.end > openEnd) openEnd = span.end;
	}
	if (open) measuredSeconds += (openEnd - openStart) / 1000;
	const hasMeasuredSpans = measuredSpans.length > 0;
	const last48Covered = coveredFrom(last48Start);
	const zoneDataComplete = recordingWindow(last48Start, at).every(
		(item) => item.measuredHighZone != null || item.z5plusMinutes !== null
	);
	// An unknown fallback total stays unavailable; it is never reported as a
	// measured zero, which could suppress a real breach.
	const z5Plus =
		!hasMeasuredSpans && last48Covered
			? sumRecordings(evidence.recordings, last48Start, at, (item) => item.z5plusMinutes)
			: null;
	const highZoneMinutes = hasMeasuredSpans ? measuredSeconds / 60 : z5Plus;
	const highZone = evaluateHighZoneTime(highZoneMinutes, last48Covered, zoneDataComplete);
	record(
		highZone,
		'48h',
		!hasMeasuredSpans && z5Plus !== null && highZone.outcome === 'breach'
			? `Recorded Z5-Z7 time in the rolling 48-hour period is ${z5Plus} minutes (at least ${HIGH_ZONE_MINUTES_LIMIT}). This is the fallback when no above-threshold spans were measured.`
			: undefined
	);

	// Seven completed days of measured zone distribution against explicit plan targets.
	const sevenDayStart = todayStart - 7 * DAY;
	const recent = recordingWindow(sevenDayStart, todayStart - 1);
	const sevenDaysCovered = coveredFrom(sevenDayStart);
	const zoneTotals =
		sevenDaysCovered &&
		recent.every(
			(item) =>
				item.zoneMinutesTotal !== null &&
				item.z1z2Minutes !== null &&
				item.z4plusMinutes !== null
		)
			? {
					total: total(recent.map((item) => item.zoneMinutesTotal!)),
					z1z2: total(recent.map((item) => item.z1z2Minutes!)),
					z4plus: total(recent.map((item) => item.z4plusMinutes!))
				}
			: null;
	const targets = plan.polarizationTargets;
	const polarization = evaluatePolarization(
		zoneTotals && zoneTotals.total > 0 ? (zoneTotals.z1z2 / zoneTotals.total) * 100 : null,
		zoneTotals && zoneTotals.total > 0 ? (zoneTotals.z4plus / zoneTotals.total) * 100 : null,
		targets?.z1z2Percent ?? null,
		targets?.z4plusPercent ?? null
	);
	record(
		polarization,
		'7d',
		polarization.outcome === 'unavailable'
			? 'Polarization comparison requires explicit plan targets, complete recording coverage and measured zone totals.'
			: undefined
	);

	// The most recent finished plan week, which need not align with calendar weeks.
	const lastPlanWeek = [...plan.weeks]
		.filter((week) => week.endDate < today)
		.sort((a, b) => b.endDate.localeCompare(a.endDate))[0];
	const lastWeekStart = lastPlanWeek ? dateTimestamp(lastPlanWeek.startDate) : null;
	const lastWeekEnd = lastPlanWeek ? dateTimestamp(addDays(lastPlanWeek.endDate, 1))! - 1 : null;
	const weekly =
		lastWeekStart !== null && lastWeekEnd !== null
			? loadSpikes(lastPlanWeek, recordingWindow(lastWeekStart, lastWeekEnd))
			: null;
	const lastWeekCovered = coveredFrom(lastWeekStart);
	if (!lastWeekCovered || !weekly || weekly.incomplete)
		unavailable(
			'guardrail-weekly-load-spike-unavailable',
			'Previous-plan-week comparison requires complete coverage and compatible measured and positive planned load for each sport.',
			'previous-plan-week'
		);
	if (lastWeekCovered && weekly)
		for (const breach of weekly.breaches)
			warning(
				'guardrail-weekly-load-spike',
				`Previous-plan-week ${breach} exceeded ${WEEKLY_LOAD_SPIKE_RATIO} times planned load. Week-to-week change is not an injury predictor.`,
				`previous-plan-week:${breach}`
			);

	// Fourteen complete UTC days, one comparable load method per sport.
	const fourteenDayStart = todayStart - 14 * DAY;
	const history = recordingWindow(fourteenDayStart, todayStart - 1);
	const sports = [...new Set(history.map((recording) => sportId(recording.sport)))].sort();
	const fourteenDaysCovered = coveredFrom(fourteenDayStart);
	if (!fourteenDaysCovered || !sports.length)
		unavailable(
			'guardrail-training-monotony-unavailable',
			'Training monotony requires fourteen complete days and positive measured load.',
			'14d'
		);
	for (const sport of sports) {
		if (!fourteenDaysCovered) break;
		const records = history.filter((item) => sportId(item.sport) === sport);
		const dailyLoads = Array.from({ length: 14 }, (_, day) =>
			sumRecordings(
				records,
				fourteenDayStart + day * DAY,
				fourteenDayStart + (day + 1) * DAY - 1,
				(recording) => (comparable(records[0]!, recording) ? recording.tss : null)
			)
		);
		if (dailyLoads.some((load) => load === null)) {
			unavailable(
				'guardrail-training-monotony-unavailable',
				`Fourteen complete calendar days of compatible ${sport} load are required to evaluate training monotony and strain.`,
				`${sport}:14d`
			);
			continue;
		}
		const loads = dailyLoads as number[];
		const monotony = evaluateMonotony(loads);
		record(
			monotony,
			`${sport}:monotony`,
			monotony.outcome === 'pass'
				? undefined
				: `${sport}: ${monotony.explanation}`
		);
		// Strain adds information only when monotony itself can be calculated.
		if (monotony.outcome !== 'unavailable') {
			const strain = evaluateStrain(loads);
			record(
				strain,
				`${sport}:strain`,
				strain.outcome === 'pass' ? undefined : `${sport}: ${strain.explanation}`
			);
		}
	}

	// Both wellness checks use the same latest same-day check-in.
	const sameDay = (checkIn: AdaptationEvidence['wellness'][number]): boolean =>
		evidence.localDay !== undefined && checkIn.day !== undefined
			? checkIn.day === evidence.localDay
			: epochToCalendarDay(checkIn.at, zone.timeZone) === today;
	const todayCheckIn = evidence.wellness.filter(sameDay).sort((a, b) => b.at - a.at)[0];
	const soreness = evaluateSoreness(todayCheckIn?.soreness ?? null);
	record(
		soreness,
		'today',
		soreness.outcome === 'unavailable' ? 'A same-day measured soreness value is required.' : undefined
	);
	const hooper = evaluateHooperLoad(
		todayCheckIn?.sleep ?? null,
		todayCheckIn?.fatigue ?? null,
		todayCheckIn?.stress ?? null,
		todayCheckIn?.soreness ?? null
	);
	record(
		hooper,
		'today',
		hooper.outcome === 'unavailable'
			? 'The same-day sleep, fatigue, stress and soreness values are required.'
			: undefined
	);

	// HRV uses the same robust personal baseline as legacy adaptation.
	const hrv = hrvBaseline(evidence.morning ?? [], evidence.morningDay ?? today);
	if (hrv.status === 'unavailable') {
		unavailable('guardrail-hrv-unavailable', hrv.reason, 'today');
	} else {
		const evaluation = evaluateHrvBelowBaseline(hrv.recent, hrv.median, hrv.robustSd);
		record(
			evaluation,
			'today',
			evaluation.outcome === 'breach'
				? `The 7-day mean ln rMSSD (${hrv.recent.toFixed(2)}) is more than half a robust standard deviation below the ${hrv.readings}-reading 60-day median (${hrv.median.toFixed(2)} ± ${hrv.robustSd.toFixed(2)}, MAD-based).`
				: undefined
		);
	}

	return ok(
		warnings.sort((a, b) => a.ruleId.localeCompare(b.ruleId) || a.id.localeCompare(b.id))
	);
}
