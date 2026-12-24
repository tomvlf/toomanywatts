// SPDX-License-Identifier: Apache-2.0
import { err, ok, type ID, type Result } from '$lib/shared-kernel/types';
import { sportId } from '$lib/shared-kernel/sports';
import type {
	AdaptationEvidence,
	AdaptationRecording,
	AppliedRule,
	Plan,
	PlanWeek,
	PlannedSession,
	WorkoutReference
} from '../model';
import { addDays, dateTimestamp } from './dates';
import { hrvBaseline } from './hrv-baseline';
import { MISS_GRACE_DAYS } from './inferred-miss';
import { durationDeviation } from './session-duration';
import { comparable, loadSpikes, plannedLoad, weekLoads } from './sport-load';

// Every rule and number here has its source and label in docs/coach-evidence.md.

/** One saved revision, evidence through `at` (epoch milliseconds), and available replacement workouts. */
export type AdaptivePlanInput = Readonly<{
	plan: Plan;
	at: number;
	confirmedMissedSessionIds: readonly ID[];
	/**
	 * Sessions the coach found missed under the recording-coverage statement. Each must be
	 * still planned and dated on or after the coverage start; see `inferMissedSessions`.
	 */
	inferredMissedSessionIds?: readonly ID[];
	evidence: AdaptationEvidence;
	workouts: readonly WorkoutReference[];
}>;

/** Separate actions from unevaluable checks so the command can audit both and adjust confidence. */
export type AdaptivePlanResult = Readonly<{
	plan: Plan;
	appliedRules: readonly AppliedRule[];
	unavailableRules: readonly AppliedRule[];
	missedSessionIds: readonly ID[];
	changedSessionIds: readonly ID[];
}>;

const DAY = 86_400_000;
/**
 * Foster (1998) strain = weekly load x monotony. The 14-day window is treated as
 * two weeks, so weekly load is the 14-day total divided by 2. This produces strain
 * values roughly half of a 7-day Foster strain for the same training pattern, so the
 * limit is set to 1000 (half of the commonly cited 2000) to compensate. No universal
 * threshold exists in the source; this is an engineering heuristic, not a validated
 * overreaching threshold.
 */
const FOSTER_STRAIN_LIMIT = 1000;
/** Capture a guardrail's stable ID alongside the reason for this particular evaluation. */
const rule = (id: string, explanation: string): AppliedRule => ({ id, explanation });
/** Sum known values only; callers verify measurements cover the required period before aggregation. */
const total = (values: readonly number[]): number => values.reduce((sum, value) => sum + value, 0);
/** Allow missing observations without admitting negative, infinite or nonnumeric measurements. */
const within = (value: number | null): boolean =>
	value === null || (Number.isFinite(value) && value >= 0);
/** Match an already validated check-in timestamp to the plan's UTC calendar day. */
const onDate = (timestamp: number, date: string): boolean =>
	new Date(timestamp).toISOString().slice(0, 10) === date;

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
 * Reject invalid snapshots and candidate metadata before changing any session.
 * Incomplete coverage or a null measurement is not malformed evidence: the
 * corresponding check can report why it could not run.
 */
function validate(input: AdaptivePlanInput): string | null {
	if (!Number.isFinite(input.at) || !Number.isFinite(new Date(input.at).getTime()))
		return 'Adaptation requires a valid clock timestamp.';
	if (
		!Array.isArray(input.evidence.recordings) ||
		!Array.isArray(input.evidence.wellness) ||
		typeof input.evidence.recordingsComplete !== 'boolean' ||
		typeof input.evidence.wellnessComplete !== 'boolean' ||
		(input.evidence.recordingsCompleteFrom !== undefined &&
			input.evidence.recordingsCompleteFrom !== null &&
			!Number.isFinite(input.evidence.recordingsCompleteFrom))
	)
		return 'Adaptation evidence must include recording and wellness arrays with explicit coverage.';
	const recordings = input.evidence.recordings;
	for (const recording of recordings) {
		if (
			!recording ||
			typeof recording.id !== 'string' ||
			!recording.id.trim() ||
			(recording.plannedSessionId !== null &&
				(typeof recording.plannedSessionId !== 'string' || !recording.plannedSessionId.trim())) ||
			!Number.isFinite(recording.recordedAt) ||
			!Number.isFinite(new Date(recording.recordedAt).getTime()) ||
			recording.recordedAt > input.at ||
			!validHighZone(recording) ||
			[
				recording.durationMinutes,
				recording.tss,
				recording.zoneMinutesTotal,
				recording.z1z2Minutes,
				recording.z4plusMinutes,
				recording.z5plusMinutes,
				recording.sessionRpe
			].some((value) => !within(value)) ||
			(recording.sessionRpe !== null && recording.sessionRpe > 10) ||
			(recording.zoneMinutesTotal !== null &&
				((recording.z1z2Minutes !== null && recording.z1z2Minutes > recording.zoneMinutesTotal) ||
					(recording.z4plusMinutes !== null &&
						recording.z4plusMinutes > recording.zoneMinutesTotal) ||
					(recording.z5plusMinutes !== null &&
						recording.z4plusMinutes !== null &&
						recording.z5plusMinutes > recording.z4plusMinutes)))
		)
			return `Adaptation recording ${recording.id} contains invalid or future measurements.`;
	}
	for (const checkIn of input.evidence.wellness) {
		if (
			!checkIn ||
			!Number.isFinite(checkIn.at) ||
			!Number.isFinite(new Date(checkIn.at).getTime()) ||
			checkIn.at > input.at ||
			(checkIn.day !== undefined &&
				(typeof checkIn.day !== 'string' ||
					!DAY_PATTERN.test(checkIn.day) ||
					dateTimestamp(checkIn.day) === null)) ||
			[checkIn.sleep, checkIn.fatigue, checkIn.stress, checkIn.soreness].some(
				(value) => value !== null && (!Number.isInteger(value) || value < 1 || value > 7)
			)
		)
			return 'Adaptation wellness evidence contains invalid or future measurements.';
	}
	if (
		input.evidence.localDay !== undefined &&
		(typeof input.evidence.localDay !== 'string' ||
			!DAY_PATTERN.test(input.evidence.localDay) ||
			dateTimestamp(input.evidence.localDay) === null)
	)
		return 'Adaptation evidence needs a valid local day for the window end.';
	for (const week of input.plan.weeks) {
		if (
			dateTimestamp(week.startDate) === null ||
			dateTimestamp(week.endDate) === null ||
			week.startDate > week.endDate
		)
			return 'Adaptation plan weeks need valid ascending UTC dates.';
		for (const session of week.sessions)
			if (dateTimestamp(session.date) === null)
				return `Adaptation session ${session.id} has an invalid date.`;
	}
	const invalidMorning = validateMorning(input);
	if (invalidMorning) return invalidMorning;
	if (new Set(input.confirmedMissedSessionIds).size !== input.confirmedMissedSessionIds.length)
		return 'Confirmed missed session IDs must be unique.';
	const inferred = input.inferredMissedSessionIds ?? [];
	if (
		new Set(inferred).size !== inferred.length ||
		inferred.some((id) => input.confirmedMissedSessionIds.includes(id))
	)
		return 'Inferred missed session IDs must be unique and not also confirmed.';
	if (
		new Set(input.workouts.map((workout) => workout.id)).size !== input.workouts.length ||
		input.workouts.some(
			(workout) =>
				!workout ||
				typeof workout.id !== 'string' ||
				!workout.id.trim() ||
				!Number.isFinite(workout.minutes) ||
				workout.minutes <= 0 ||
				!['easy', 'hard'].includes(workout.intensity) ||
				!within(workout.estimatedTss)
		)
	)
		return 'Adaptation workout references must have unique IDs and valid prescription metadata.';
	return null;
}

/**
 * Sum one measure over inclusive millisecond bounds. Call only with complete
 * recording coverage: an empty interval contributes zero, whereas even one
 * missing or incompatible reading makes the interval total unknown.
 */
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

/**
 * Rebuild scheduled totals after status changes or substitutions. Completed
 * sessions retain their prescribed values here; measured load belongs to
 * the evidence comparisons. Keep missed and withheld rows for history only.
 */
export function recalculateWeek(week: PlanWeek, sessions: readonly PlannedSession[]): PlanWeek {
	const scheduled = sessions.filter(
		(session) => session.status === 'planned' || session.status === 'completed'
	);
	// An aggregate that was unknown stays unknown while the week holds no sessions
	// to measure: an empty week is missing information, not a measured zero.
	const keepUnknown = (original: number | null, recomputed: number | null): number | null =>
		original === null && recomputed === 0 && sessions.length === 0 ? null : recomputed;
	const sportLoads = weekLoads(week).map((source) => ({
		...source,
		scheduledTss: keepUnknown(source.scheduledTss, plannedLoad(source, scheduled))
	}));
	return {
		...week,
		sessions,
		scheduledMinutes: total(scheduled.map((session) => session.minutes)),
		...(week.sportLoads && { sportLoads }),
		scheduledTss:
			sportLoads.length === 1 ? keepUnknown(week.scheduledTss, sportLoads[0]!.scheduledTss) : null
	};
}

const DAY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

/** Morning readings must be real days up to the evidence's own day, with plausible values. */
function validateMorning(input: AdaptivePlanInput): string | null {
	const { morning, morningDay } = input.evidence;
	if (morning === undefined && morningDay === undefined) return null;
	const today = new Date(input.at).toISOString().slice(0, 10);
	if (
		typeof morningDay !== 'string' ||
		!DAY_PATTERN.test(morningDay) ||
		dateTimestamp(morningDay) === null ||
		morningDay < addDays(today, -1) ||
		morningDay > addDays(today, 1)
	)
		return 'Morning evidence needs the local day it ends on, within a day of today.';
	const days = new Set<string>();
	for (const item of morning ?? []) {
		if (
			!item ||
			typeof item.day !== 'string' ||
			!DAY_PATTERN.test(item.day) ||
			dateTimestamp(item.day) === null ||
			item.day > morningDay ||
			days.has(item.day) ||
			(item.hrv !== null && !(Number.isFinite(item.hrv) && item.hrv > 0 && item.hrv <= 300)) ||
			(item.restingHr !== null &&
				!(Number.isFinite(item.restingHr) && item.restingHr >= 20 && item.restingHr <= 150))
		)
			return 'Morning evidence contains an invalid, repeated or future reading.';
		days.add(item.day);
	}
	return null;
}

/**
 * Propose a revision for AdaptAfterMissedSessions without mutating the saved
 * plan. Reconcile explicit links and misses, then let successive guardrails
 * reduce work in place on the calendar. Contradictory associations fail the
 * request; missing evidence never counts as confirmation of a missed session.
 */
export function adaptPlan(input: AdaptivePlanInput): Result<AdaptivePlanResult> {
	const invalid = validate(input);
	if (invalid) return err(invalid);
	const { plan, evidence, at, workouts } = input;
	const today = new Date(at).toISOString().slice(0, 10);
	const todayStart = dateTimestamp(today)!;
	const unavailableRules: AppliedRule[] = [];
	const appliedRules: AppliedRule[] = [];
	// A coverage start lets windows inside it run while older windows stay unknown.
	const coveredFrom = (start: number | null): boolean =>
		start !== null &&
		(evidence.recordingsComplete ||
			(typeof evidence.recordingsCompleteFrom === 'number' &&
				start >= evidence.recordingsCompleteFrom));
	const missedSessionIds = [...input.confirmedMissedSessionIds].sort();
	// Recordings outside this plan can still affect load checks. Only a matching
	// session ID creates an association, and its sport must agree.
	const knownSessions = new Map(
		plan.weeks.flatMap((week) => week.sessions.map((session) => [session.id, session] as const))
	);
	for (const recording of evidence.recordings) {
		const linked = recording.plannedSessionId && knownSessions.get(recording.plannedSessionId);
		if (linked && sportId(recording.sport) !== sportId(linked.sport))
			return err(
				`Recording ${recording.id} and planned session ${linked.id} have different sports.`
			);
	}
	for (const id of missedSessionIds) {
		const session = knownSessions.get(id);
		if (!session) return err(`Confirmed missed session ${id} is not in plan ${plan.id}.`);
		if (session.date > today) return err(`Future session ${id} cannot be marked missed.`);
		if (session.status === 'completed' || session.status === 'withheld')
			return err(`Session ${id} is not an outstanding planned session.`);
		if (evidence.recordings.some((recording) => recording.plannedSessionId === id))
			return err(`Session ${id} cannot be both recorded and confirmed missed.`);
	}
	const inferredIds = [...(input.inferredMissedSessionIds ?? [])].sort();
	for (const id of inferredIds) {
		const session = knownSessions.get(id);
		if (!session) return err(`Inferred missed session ${id} is not in plan ${plan.id}.`);
		if (session.date >= today) return err(`Session ${id} is not over yet.`);
		if (session.status !== 'planned') return err(`Session ${id} is not an open planned session.`);
		if (evidence.recordings.some((recording) => recording.plannedSessionId === id))
			return err(`Session ${id} has a linked recording.`);
		// Only the coverage statement makes an absent activity mean a missed session.
		const start = dateTimestamp(session.date);
		if (
			start === null ||
			typeof evidence.recordingsCompleteFrom !== 'number' ||
			start < evidence.recordingsCompleteFrom
		)
			return err(`Session ${id} is before your recordings are complete.`);
		// The caller's inference is re-checked here, not trusted: the grace days must
		// have ended, and no activity of the session's sport may exist in them. The
		// evidence window must cover the grace window (AdaptAfterMissedSessions reads
		// back to the oldest inferred session for exactly this reason).
		if (addDays(session.date, MISS_GRACE_DAYS) > today)
			return err(`Session ${id} is still inside its grace period.`);
		const graceEnd = dateTimestamp(addDays(session.date, MISS_GRACE_DAYS - 1))! + DAY - 1;
		if (
			evidence.recordings.some(
				(recording) =>
					sportId(recording.sport) === sportId(session.sport) &&
					recording.recordedAt >= start &&
					recording.recordedAt <= graceEnd
			)
		)
			return err(`Session ${id} has an activity of its sport before its grace period ended.`);
	}
	const markedMissed = new Set(missedSessionIds);
	const inferredMissed = new Set(inferredIds);
	// Several guardrails may touch the same prescription. Report its ID once.
	const changed = new Set<ID>();
	let weeks = plan.weeks.map((week) =>
		recalculateWeek(
			week,
			week.sessions.map((session) => {
				const matched = evidence.recordings.some(
					(recording) => recording.plannedSessionId === session.id
				);
				if (markedMissed.has(session.id) && (session.status !== 'missed' || session.missedBy)) {
					// The athlete's confirmation turns an inferred miss into a confirmed one.
					changed.add(session.id);
					const confirmed: PlannedSession = { ...session, status: 'missed' };
					delete (confirmed as { missedBy?: string }).missedBy;
					return confirmed;
				}
				if (inferredMissed.has(session.id)) {
					changed.add(session.id);
					return { ...session, status: 'missed', missedBy: 'coverage' };
				}
				if (matched && session.status === 'planned') {
					changed.add(session.id);
					return { ...session, status: 'completed' };
				}
				return session;
			})
		)
	);

	if (changed.size) {
		appliedRules.push(
			rule(
				'session-reconciliation',
				'Recorded linked sessions are marked completed; only explicitly confirmed missed sessions are marked missed. Absence of a recording is never treated as proof of a missed workout.'
			)
		);
	}
	// Compare against the original status so only newly reconciled sessions
	// explain a duration mismatch. Neither short nor long rides shift future minutes.
	for (const session of plan.weeks.flatMap((week) => week.sessions)) {
		const recording = evidence.recordings.find(
			(item) => item.plannedSessionId === session.id && session.status === 'planned'
		);
		if (!recording) continue;
		const deviation = durationDeviation(session.id, session.minutes, recording.durationMinutes);
		if (deviation) appliedRules.push(deviation);
	}
	for (const id of missedSessionIds) {
		if (changed.has(id))
			appliedRules.push(
				rule(
					'missed-session-no-make-up',
					`Confirmed missed session ${id} is retained as missed; its load is not moved or added to another day.`
				)
			);
	}
	for (const id of inferredIds)
		appliedRules.push(
			rule(
				'coverage-inferred-miss',
				`Session ${id} is marked missed: its day and the day after have ended with no activity of its sport, and your recordings are complete since before it. An activity that arrives later still completes it. Its load is not moved or added to another day.`
			)
		);

	/** Read the current working schedule in plan order, including changes made by earlier rules. */
	const flatSessions = (): PlannedSession[] => weeks.flatMap((week) => week.sessions);
	/**
	 * Downgrade one still-planned hard session without moving it or changing
	 * its ID. Choose the longest fitting easy option or withhold the session.
	 * Update working weeks and audit reasons; false means the ID was not eligible.
	 */
	const replaceHardSession = (sessionId: ID, ruleId: string, explanation: string): boolean => {
		let found = false;
		weeks = weeks.map((week) =>
			recalculateWeek(
				week,
				week.sessions.map((session) => {
					if (
						session.id !== sessionId ||
						session.status !== 'planned' ||
						session.intensity !== 'hard'
					)
						return session;
					found = true;
					// A known prescription requires a comparable, no-higher estimate.
					// A missing estimate stays unknown even if a replacement supplies one.
					const easyWorkouts = workouts
						.filter(
							(workout) =>
								workout.intensity === 'easy' &&
								sportId(workout.sport) === sportId(session.sport) &&
								workout.minutes <= session.minutes &&
								(session.estimatedTss === null ||
									(comparable(workout, session) &&
										workout.estimatedTss !== null &&
										workout.estimatedTss <= session.estimatedTss))
						)
						.sort((a, b) => b.minutes - a.minutes || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
					const replacement = easyWorkouts[0];
					changed.add(session.id);
					if (!replacement)
						return {
							...session,
							status: 'withheld',
							appliedRules: [...session.appliedRules, rule(ruleId, explanation)]
						};
					return {
						...session,
						workoutId: replacement.id,
						loadMethod: comparable(session, replacement) ? session.loadMethod : 'none',
						minutes: replacement.minutes,
						intensity: 'easy',
						estimatedTss: session.estimatedTss === null ? null : replacement.estimatedTss,
						appliedRules: [...session.appliedRules, rule(ruleId, explanation)]
					};
				})
			)
		);
		if (found) appliedRules.push(rule(ruleId, explanation));
		return found;
	};
	/**
	 * Apply a guardrail in candidate order, counting only actual downgrades or
	 * withdrawals against its limit. Record the breach even if nothing remains.
	 */
	const reduceSessions = (
		sessions: readonly PlannedSession[],
		maximum: number,
		ruleId: string,
		explanation: string
	): number => {
		let reduced = 0;
		for (const session of sessions) {
			if (reduced >= maximum) break;
			if (session.status === 'planned' && session.intensity === 'hard') {
				if (replaceHardSession(session.id, ruleId, explanation)) reduced += 1;
			}
		}
		if (!reduced)
			appliedRules.push(
				rule(ruleId, `${explanation} No eligible hard session remained to change.`)
			);
		return reduced;
	};
	/** Act only on today's hard slot, logging a no-op rather than borrowing another day's session. */
	const keepTodayEasy = (ruleId: string, explanation: string): void => {
		const todayHard = flatSessions().find(
			(session) =>
				session.date === today && session.status === 'planned' && session.intensity === 'hard'
		);
		if (todayHard) replaceHardSession(todayHard.id, ruleId, explanation);
		else appliedRules.push(rule(ruleId, `${explanation} No hard session is scheduled today.`));
	};
	/** Record an evidence gap separately from a guardrail breach for the adaptation audit. */
	const unavailable = (id: string, explanation: string): void => {
		unavailableRules.push(rule(id, explanation));
	};
	/** Select all sports within inclusive bounds; callers decide which measures can be pooled. */
	const recordingWindow = (from: number, through: number) =>
		evidence.recordings.filter(
			(recording) => recording.recordedAt >= from && recording.recordedAt <= through
		);
	// Compare actual load with the original prescription, not the reduced
	// schedule under construction. A breach in one sport can protect any sport today.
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
	if (!yesterdayCovered || daily.incomplete) {
		unavailable(
			'guardrail-yesterday-hard-unavailable',
			'Yesterday’s comparison needs complete recording coverage and compatible measured and planned load for each sport.'
		);
	}
	// Independent branches allow a known breach and another sport's evidence gap to coexist.
	if (yesterdayCovered && daily.breaches.length) {
		keepTodayEasy(
			'guardrail-yesterday-hard',
			`Yesterday’s ${daily.breaches.join(', ')} exceeded 1.5 times the greater of planned daily load and one seventh of the containing week's TSS target; keep today easy.`
		);
	}

	// High-zone exposure uses a rolling period ending now, not the last two calendar days.
	const last48Start = at - 48 * 60 * 60 * 1000;
	const measuredSpans = evidence.recordings
		.flatMap((recording) => {
			const zone = recording.measuredHighZone;
			// Analysis measures rides against FTP and runs against hill-adjusted threshold speed.
			return zone && zone.firstAt >= last48Start && zone.lastAt <= at ? [zone] : [];
		})
		// Each span contributes its measured seconds from its start; overlapping spans
		// (duplicate imports of one effort) merge into their union, so shared time is
		// counted once and partially overlapping spans are never undercounted.
		// validHighZone bounds the window below by the span's own seconds, so the
		// interval never reaches past the measured window by more than one sample.
		.map((zone) => ({
			start: zone.firstAt,
			end: zone.firstAt + zone.seconds * 1000
		}))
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
		} else if (span.end > openEnd) {
			openEnd = span.end;
		}
	}
	if (open) measuredSeconds += (openEnd - openStart) / 1000;
	// Primary metric: time above 105% of threshold from measured high-zone spans.
	// Fallback: Z5+ minutes from zone distribution, used only when no measured spans exist.
	// These measure different things (105% of FTP vs HR/power zone 5), so they are not
	// independent checks — one primary metric with a documented fallback.
	const hasMeasuredSpans = measuredSpans.length > 0;
	const coverageComplete = coveredFrom(last48Start);
	// Clearing the check needs zone data for every recording in the window, not
	// just the ones that happen to carry a span: an unmeasured recording could
	// hide additional high-zone time.
	const zoneDataComplete = recordingWindow(last48Start, at).every(
		(item) => item.measuredHighZone != null || item.z5plusMinutes !== null
	);
	const z5Plus =
		!hasMeasuredSpans && coverageComplete
			? sumRecordings(evidence.recordings, last48Start, at, (item) => item.z5plusMinutes)
			: null;
	if (measuredSeconds >= 25 * 60) {
		keepTodayEasy(
			'guardrail-high-zone-time',
			`Saved sessions show at least ${Math.floor(measuredSeconds / 60)} minutes above 105% of threshold (FTP on rides, hill-adjusted threshold speed on runs) in the last 48 hours. That meets the 25-minute limit; keep today's planned session easy.`
		);
	} else if (!coverageComplete) {
		// Incomplete coverage: cannot rule out additional high-zone time in the unobserved period.
		unavailable(
			'guardrail-high-zone-time-unavailable',
			'Known high-zone time did not establish a breach. Complete 48-hour coverage and zone measurements are needed to clear the check.'
		);
	} else if (!zoneDataComplete) {
		unavailable(
			'guardrail-high-zone-time-unavailable',
			'Known high-zone time did not establish a breach. Every recording in the 48-hour window needs zone measurements (above-threshold spans or zone minutes) to clear the check.'
		);
	} else if (!hasMeasuredSpans && z5Plus !== null && z5Plus >= 25) {
		keepTodayEasy(
			'guardrail-high-zone-time',
			`Recorded Z5-Z7 time in the rolling 48-hour period is ${z5Plus} minutes (at least 25); keep today's planned session easy. This is a fallback when no above-threshold spans were measured.`
		);
	}
	// Otherwise the data was sufficient and showed no breach: the check passes silently.
	// Pool measured zone minutes over seven completed days. A ratio of totals
	// weights long sessions correctly and keeps Z3 in the denominator.
	const sevenDayStart = todayStart - 7 * DAY;
	const sevenDayThrough = todayStart - 1;
	const recent = recordingWindow(sevenDayStart, sevenDayThrough);
	const targets = plan.polarizationTargets;
	const sevenDaysCovered = coveredFrom(sevenDayStart);
	const zoneTotals =
		sevenDaysCovered &&
		recent.every(
			(item) =>
				item.zoneMinutesTotal !== null && item.z1z2Minutes !== null && item.z4plusMinutes !== null
		)
			? {
					total: total(recent.map((item) => item.zoneMinutesTotal!)),
					z1z2: total(recent.map((item) => item.z1z2Minutes!)),
					z4plus: total(recent.map((item) => item.z4plusMinutes!))
				}
			: null;
	if (!targets || !sevenDaysCovered || !zoneTotals || zoneTotals.total === 0) {
		unavailable(
			'guardrail-polarization-unavailable',
			'Polarization comparison requires explicit plan targets, complete recording coverage and measured zone totals.'
		);
	} else {
		const z1z2Percent = (zoneTotals.z1z2 / zoneTotals.total) * 100;
		const z4plusPercent = (zoneTotals.z4plus / zoneTotals.total) * 100;
		// Tolerances are percentage points above the hard target or below the easy target.
		if (z4plusPercent > targets.z4plusPercent + 8 || z1z2Percent < targets.z1z2Percent - 10) {
			reduceSessions(
				flatSessions().filter((session) => session.date >= today),
				2,
				'guardrail-polarization-breach',
				'Recent measured zone distribution breached the explicitly declared plan target; lower up to the next two hard sessions by using an existing easy workout or withholding the session.'
			);
		}
	}

	// Load spikes use the most recent finished plan week, which need not align
	// with either a calendar week or the seven-day zone totals.
	const lastPlanWeek = [...plan.weeks]
		.filter((week) => week.endDate < today)
		.sort((a, b) => b.endDate.localeCompare(a.endDate))[0];
	const lastWeekStart = lastPlanWeek ? dateTimestamp(lastPlanWeek.startDate) : null;
	const lastWeekEnd = lastPlanWeek ? dateTimestamp(addDays(lastPlanWeek.endDate, 1))! - 1 : null;
	const weekly =
		lastWeekStart !== null && lastWeekEnd !== null
			? loadSpikes(lastPlanWeek, recordingWindow(lastWeekStart, lastWeekEnd))
			: null;
	// Accumulate every cause but apply only one budget cut per evaluation.
	const weeklyScaleReasons: AppliedRule[] = [];
	const lastWeekCovered = coveredFrom(lastWeekStart);
	if (!lastWeekCovered || !weekly || weekly.incomplete) {
		unavailable(
			'guardrail-weekly-load-spike-unavailable',
			'Previous-plan-week comparison requires complete coverage and compatible measured and positive planned load for each sport.'
		);
	}
	if (lastWeekCovered && weekly?.breaches.length) {
		weeklyScaleReasons.push(
			rule(
				'guardrail-weekly-load-spike',
				`Previous-plan-week ${weekly.breaches.join(', ')} exceeded 1.5 times planned load. This keeps training near the plan; it is not an injury predictor, since week-to-week change was not associated with running injuries (Frandsen et al. 2025) and acute:chronic ratios lack supporting evidence (Impellizzeri et al. 2020).`
			)
		);
	}

	const fourteenDayStart = todayStart - 14 * DAY;
	const history = recordingWindow(fourteenDayStart, todayStart - 1);
	const sports = [...new Set(history.map((recording) => sportId(recording.sport)))].sort();
	const fourteenDaysCovered = coveredFrom(fourteenDayStart);
	if (!fourteenDaysCovered || !sports.length)
		unavailable(
			'guardrail-training-monotony-unavailable',
			'Training monotony requires fourteen complete days and positive measured load.'
		);
	for (const sport of sports) {
		if (!fourteenDaysCovered) break;
		const records = history.filter((item) => sportId(item.sport) === sport);
		// Require one comparable method per sport over all fourteen complete
		// UTC days. A method change invalidates the affected day's sum.
		const dailyLoads = Array.from({ length: 14 }, (_, day) =>
			sumRecordings(
				records,
				fourteenDayStart + day * DAY,
				fourteenDayStart + (day + 1) * DAY - 1,
				(recording) => (comparable(records[0], recording) ? recording.tss : null)
			)
		);
		const measuredDailyLoads = dailyLoads.filter((load): load is number => load !== null);
		if (measuredDailyLoads.length !== 14) {
			unavailable(
				'guardrail-training-monotony-unavailable',
				`Fourteen complete calendar days of compatible ${sport} load are required to evaluate training monotony.`
			);
		} else {
			// Foster monotony = mean daily load / population standard deviation.
			// Constant positive load trips the rule; an all-zero series has no ratio.
			const meanDailyTss = total(measuredDailyLoads) / measuredDailyLoads.length;
			const standardDeviation = Math.sqrt(
				total(measuredDailyLoads.map((load) => (load - meanDailyTss) ** 2)) /
					measuredDailyLoads.length
			);
			if (meanDailyTss === 0) {
				unavailable(
					'guardrail-training-monotony-unavailable',
					'Training monotony is undefined when measured load is zero for the full period.'
				);
			} else {
				if (standardDeviation === 0 || meanDailyTss / standardDeviation > 2) {
					weeklyScaleReasons.push(
						rule(
							'guardrail-training-monotony',
							`Foster daily-load monotony for ${sport} over the prior fourteen days exceeded 2.0.`
						)
					);
				}
				// Foster strain = weekly load x monotony over the same fourteen-day
				// series. Zero variation has no meaningful product; the monotony
				// breach already covers constant load.
				if (standardDeviation > 0) {
					const weeklyLoad = total(measuredDailyLoads) / 2;
					if ((weeklyLoad * meanDailyTss) / standardDeviation > FOSTER_STRAIN_LIMIT) {
						weeklyScaleReasons.push(
							rule(
								'guardrail-training-strain',
								`Foster weekly strain for ${sport} over the prior fourteen days (weekly load ${Math.round(weeklyLoad)} x monotony) exceeded ${FOSTER_STRAIN_LIMIT}; an engineering heuristic, not a validated overreaching threshold.`
							)
						);
					}
				}
			}
		}
	}

	if (weeklyScaleReasons.length) {
		// Skip the current partial week. Reduce the first upcoming microcycle that has
		// planned sessions and a known TSS budget; a week without a budget cannot be
		// scaled, so look past it rather than declaring the reduction unavailable while
		// a later week could still absorb it.
		const nextWeek = weeks.find(
			(week) =>
				week.startDate > today &&
				week.sessions.some((session) => session.status === 'planned') &&
				weekLoads(week).some((load) => load.targetTss !== null)
		);
		const reasonText = weeklyScaleReasons.map((item) => item.explanation).join(' ');
		appliedRules.push(...weeklyScaleReasons);
		// The same recordings are checked again after every activity, check-in and reading.
		// A week keeps the one cut it has instead of losing another 15% each time.
		if (nextWeek?.appliedRules.some(({ id }) => id === 'guardrail-weekly-load-reduction')) {
			appliedRules.push(
				rule(
					'guardrail-weekly-load-reduction',
					`${reasonText} The next microcycle already has its 15% reduction; it is not cut again.`
				)
			);
		} else if (nextWeek) {
			// One trigger scales every known sport target, without summing unlike methods.
			const sportLoads = weekLoads(nextWeek).map((item) => ({
				...item,
				targetTss: item.targetTss === null ? null : Math.floor(item.targetTss * 0.85)
			}));
			const targetTss = sportLoads.length === 1 ? sportLoads[0].targetTss : null;
			// The week records the reduction so a later replan keeps it as saved.
			weeks = weeks.map((week) =>
				week.id === nextWeek.id
					? {
							...week,
							targetTss,
							sportLoads,
							appliedRules: [
								...week.appliedRules,
								rule(
									'guardrail-weekly-load-reduction',
									`${reasonText} Reduce this microcycle's TSS budget by 15%.`
								)
							]
						}
					: week
			);
			const upcomingHard = flatSessions().filter(
				(session) =>
					session.date >= nextWeek.startDate &&
					session.date <= nextWeek.endDate &&
					session.status === 'planned' &&
					session.intensity === 'hard'
			);
			reduceSessions(
				upcomingHard.slice(0, 1),
				1,
				'guardrail-weekly-load-reduction',
				`${reasonText} Reduce next-microcycle TSS budget by 15% and remove one hard session.`
			);
			// After the shared hard-session reduction, enforce each remaining known
			// ceiling separately. Re-read totals after every change to avoid overcutting.
			for (const budget of sportLoads) {
				let updatedWeek = weeks.find((week) => week.id === nextWeek.id)!;
				while (
					weekLoads(updatedWeek).some(
						(load) =>
							load.sport === budget.sport &&
							load.targetTss !== null &&
							load.scheduledTss !== null &&
							load.scheduledTss > load.targetTss
					)
				) {
					const nextHard = updatedWeek.sessions.find(
						(session) =>
							session.status === 'planned' &&
							session.intensity === 'hard' &&
							comparable(session, budget)
					);
					if (nextHard) {
						replaceHardSession(
							nextHard.id,
							'guardrail-weekly-load-reduction',
							'Reduce scheduled load to the lower next-microcycle TSS budget; do not move removed load to another day.'
						);
					} else {
						// If no compatible hard option remains, withhold whole planned
						// sessions in descending load order. Never undo completed work.
						const highestLoad = [...updatedWeek.sessions]
							.filter((session) => session.status === 'planned' && comparable(session, budget))
							.sort(
								(a, b) =>
									(b.estimatedTss ?? 0) - (a.estimatedTss ?? 0) ||
									(a.id < b.id ? -1 : a.id > b.id ? 1 : 0)
							)[0];
						if (!highestLoad) break;
						changed.add(highestLoad.id);
						weeks = weeks.map((week) =>
							week.id === updatedWeek.id
								? recalculateWeek(
										week,
										week.sessions.map((session) =>
											session.id === highestLoad.id
												? {
														...session,
														status: 'withheld',
														appliedRules: [
															...session.appliedRules,
															rule(
																'guardrail-weekly-load-reduction',
																'Withhold the next highest-load session to meet the reduced weekly TSS budget; do not move it to another day.'
															)
														]
													}
												: session
										)
									)
								: week
						);
					}
					updatedWeek = weeks.find((week) => week.id === nextWeek.id)!;
				}
			}
		} else {
			appliedRules.push(
				rule(
					'guardrail-weekly-load-reduction-unavailable',
					`${reasonText} No upcoming microcycle with a known TSS budget is available to reduce.`
				)
			);
		}
	}

	// Evaluate both wellness checks from the same latest check-in. Soreness
	// alone can be usable even if another missing item prevents a Hooper score.
	// A check-in counts for today by the athlete's local day when the evidence
	// reader supplies one (a morning check-in east of UTC still gates today's
	// session); without local days the plan's UTC calendar day decides.
	const sameDay = (checkIn: AdaptationEvidence['wellness'][number]): boolean =>
		evidence.localDay !== undefined && checkIn.day !== undefined
			? checkIn.day === evidence.localDay
			: onDate(checkIn.at, today);
	const todayCheckIn = evidence.wellness
		.filter(sameDay)
		.sort((a, b) => b.at - a.at)[0];
	if (!todayCheckIn || todayCheckIn.soreness === null) {
		unavailable(
			'guardrail-soreness-unavailable',
			"A same-day measured soreness value is required."
		);
	} else if (todayCheckIn.soreness >= 6) {
		reduceSessions(
			flatSessions().filter((session) => session.date === today),
			1,
			'guardrail-soreness',
			'Reported soreness is at least 6 on the source scale; withhold hard work today in favor of an existing easy session.'
		);
	}
	if (
		!todayCheckIn ||
		[todayCheckIn.sleep, todayCheckIn.fatigue, todayCheckIn.stress, todayCheckIn.soreness].some(
			(value) => value === null
		)
	) {
		unavailable(
			'guardrail-hooper-unavailable',
			'The same-day sleep, fatigue, stress and soreness values are required.'
		);
	} else if (
		todayCheckIn.sleep! + todayCheckIn.fatigue! + todayCheckIn.stress! + todayCheckIn.soreness! >=
		18
	) {
		reduceSessions(
			flatSessions().filter((session) => session.date === today),
			1,
			'guardrail-hooper-load',
			'The measured sleep, fatigue, stress and soreness score totals at least 18; avoid hard work today.'
		);
	}

	// HRV-guided training: the 7-day ln rMSSD mean against the athlete's own 60 days.
	// Resting heart rate travels with the readings but no rule acts on it.
	const hrv = hrvBaseline(evidence.morning ?? [], evidence.morningDay ?? today);
	if (hrv.status === 'unavailable') {
		unavailable('guardrail-hrv-unavailable', hrv.reason);
	} else if (hrv.status === 'low') {
		reduceSessions(
			flatSessions().filter((session) => session.date === today),
			1,
			'guardrail-hrv-below-baseline',
			`The 7-day mean ln rMSSD (${hrv.recent.toFixed(2)}) is more than half a robust standard deviation below the ${hrv.readings}-reading 60-day median (${hrv.median.toFixed(2)} ± ${hrv.robustSd.toFixed(2)}, MAD-based); replace hard work today with an existing easy session.`
		);
	}

	// Unlike the completed-day load windows, session RPE includes today and
	// the two prior UTC days. Each recording has equal weight regardless of duration.
	const threeDayStart = todayStart - 2 * DAY;
	const threeDayRecordings = recordingWindow(threeDayStart, at);
	if (
		!coveredFrom(threeDayStart) ||
		!threeDayRecordings.length ||
		threeDayRecordings.some((item) => item.sessionRpe === null)
	) {
		unavailable(
			'guardrail-session-rpe-unavailable',
			'Three-day mean session-RPE requires complete recording coverage and a measured RPE for every recording in the period.'
		);
	} else {
		const meanRpe =
			total(threeDayRecordings.map((item) => item.sessionRpe!)) / threeDayRecordings.length;
		const todayHard = flatSessions().find(
			(session) =>
				session.date === today && session.status === 'planned' && session.intensity === 'hard'
		);
		if (meanRpe >= 7 && todayHard)
			replaceHardSession(
				todayHard.id,
				'guardrail-high-session-rpe',
				`Three-day mean session-RPE is ${meanRpe.toFixed(1)} (at least 7); use an existing easy workout today.`
			);
		else if (meanRpe >= 7)
			appliedRules.push(
				rule(
					'guardrail-high-session-rpe',
					`Three-day mean session-RPE is ${meanRpe.toFixed(1)} (at least 7); no hard session is scheduled today.`
				)
			);
	}

	// Check adjacent hard dates across sport and week boundaries after all
	// reductions. Resolve a spacing conflict at the later slot, never by moving it.
	// Re-read the working schedule after every downgrade: a session already eased
	// no longer constrains the spacing of the hard sessions that follow it.
	for (;;) {
		const futureHard = flatSessions()
			.filter(
				(session) =>
					session.date >= today && session.status === 'planned' && session.intensity === 'hard'
			)
			.sort((a, b) => a.date.localeCompare(b.date));
		const conflict = futureHard.find(
			(session, index) =>
				index > 0 &&
				dateTimestamp(session.date)! - dateTimestamp(futureHard[index - 1]!.date)! < 2 * DAY
		);
		if (!conflict) break;
		if (
			!replaceHardSession(
				conflict.id,
				'guardrail-hard-spacing',
				'Preserve at least two calendar days between remaining planned hard sessions.'
			)
		)
			break;
	}
	if (plan.weeks.some((week) => week.phase === 'taper' && week.endDate >= today))
		appliedRules.push(
			rule(
				'taper-integrity',
				'Adaptation does not add or move sessions during taper; any guardrail action only maintains or reduces the existing taper load.'
			)
		);
	appliedRules.push(
		rule(
			'ramp-rate',
			'Adaptation adds no sessions or training load; missed work is not redistributed and all changes preserve the existing ramp ceiling.'
		)
	);

	// A budget-only change also advances the revision. Reasons alone belong
	// in the audit and should not invalidate today's decision ID.
	const normalizedWeeks = weeks.map((week) => recalculateWeek(week, week.sessions));
	const wasChanged =
		changed.size > 0 ||
		normalizedWeeks.some((week, index) => {
			const original = plan.weeks[index];
			return (
				week.sportLoads?.some(
					(load, i) =>
						load.targetTss !== original?.sportLoads?.[i]?.targetTss ||
						load.scheduledTss !== original?.sportLoads?.[i]?.scheduledTss
				) ||
				week.targetTss !== original?.targetTss ||
				week.scheduledMinutes !== original?.scheduledMinutes ||
				week.scheduledTss !== original?.scheduledTss
			);
		});
	const nextPlan: Plan = {
		...plan,
		revision: wasChanged ? plan.revision + 1 : plan.revision,
		weeks: normalizedWeeks,
		workoutIds: [
			...new Set(
				normalizedWeeks.flatMap((week) => week.sessions.map((session) => session.workoutId))
			)
		].sort()
	};
	return ok({
		plan: nextPlan,
		appliedRules,
		unavailableRules,
		missedSessionIds: [...missedSessionIds, ...inferredIds].sort(),
		changedSessionIds: [...changed].sort()
	});
}
