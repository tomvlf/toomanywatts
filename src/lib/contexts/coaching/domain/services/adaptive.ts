// SPDX-License-Identifier: Apache-2.0
/**
 * @file Adjusts a plan to what really happened. It only makes work lighter; missed training is never made
 * up for.
 */

import { total } from '$lib/shared-kernel/arrays';
import { err, ok, type ID, type Result } from '$lib/shared-kernel/types';
import { sportId } from '$lib/shared-kernel/sports';
import type {
	AdaptationEvidence,
	AppliedRule,
	Plan,
	PlanWeek,
	PlannedSession,
	WorkoutReference
} from '../model';
import { invalidEvidence, missingOrMeasured } from './adaptation-evidence';
import { addDays, dateTimestamp, daysBetween } from './dates';
import { WEEKLY_LOAD_REDUCTION } from './guardrail-evaluators';
import { evaluateGuardrails, type GuardrailFinding } from './guardrails';
import { MISS_GRACE_DAYS } from './inferred-miss';
import { planCalendar } from './plan-day';
import { durationDeviation } from './session-duration';
import { comparable, plannedLoad, weekLoads } from './sport-load';

// Every rule and number here has its source and label in docs/coach-evidence.md.

/** One saved revision, evidence through `at` (epoch milliseconds), and available replacement workouts. */
export type AdaptivePlanInput = Readonly<{
	/** The plan as it is saved. */
	plan: Plan;
	/** Now, in Unix milliseconds. */
	at: number;
	/** The sessions the athlete says they missed. */
	confirmedMissedSessionIds: readonly ID[];
	/**
	 * Sessions the coach found missed under the recording-coverage statement. Each must be
	 * still planned and dated on or after the coverage start; see `inferMissedSessions`.
	 */
	inferredMissedSessionIds?: readonly ID[];
	/** The facts about recent training. */
	evidence: AdaptationEvidence;
	/** The workouts to choose from. */
	workouts: readonly WorkoutReference[];
}>;

/** Separate actions from unevaluable checks so the command can audit both and adjust confidence. */
export type AdaptivePlanResult = Readonly<{
	/** The plan after the changes. */
	plan: Plan;
	/** The rules that changed something. */
	appliedRules: readonly AppliedRule[];
	/** The checks that could not run, and why. */
	unavailableRules: readonly AppliedRule[];
	/** The sessions that were missed. */
	missedSessionIds: readonly ID[];
	/** The sessions that changed. */
	changedSessionIds: readonly ID[];
}>;

/** Capture a guardrail's stable ID alongside the reason for this particular evaluation. */
const rule = (id: string, explanation: string): AppliedRule => ({ id, explanation });
/** Whether a session is hard and still to come. */
const isOpenHard = (session: PlannedSession): boolean =>
	session.status === 'planned' && session.intensity === 'hard';

/** Daily load rules that may also ease a goal-directed plan; its other warnings stay read-only. */
const GOAL_LOAD_RULES: ReadonlySet<string> = new Set([
	'guardrail-yesterday-hard',
	'guardrail-high-zone-time',
	'guardrail-high-session-rpe',
	'guardrail-today-hard'
]);
const GOAL_LOAD_AUDIT_RULES: ReadonlySet<string> = new Set([
	...GOAL_LOAD_RULES,
	'guardrail-yesterday-hard-unavailable',
	'guardrail-high-zone-time-unavailable',
	'guardrail-session-rpe-unavailable',
	'guardrail-today-hard-unavailable'
]);

/** Whether a later goal replan must preserve this daily-load reduction. */
export const goalLoadAdapted = (session: PlannedSession): boolean =>
	session.appliedRules.some(({ id }) => GOAL_LOAD_RULES.has(id));

/** The athlete chose this session's day, by moving it there or by adding it. */
const placedByAthlete = (session: PlannedSession): boolean =>
	session.appliedRules.some(({ id }) => id === 'athlete-move' || id === 'athlete-add');

/** Reject an invalid request, plan or catalog before changing any session. */
function validate(input: AdaptivePlanInput): string | null {
	if (!Number.isFinite(input.at) || !Number.isFinite(new Date(input.at).getTime()))
		return 'Adaptation requires a valid clock timestamp.';
	const evidence = invalidEvidence(input.evidence, input.at);
	if (evidence) return evidence;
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
	const confirmed = input.confirmedMissedSessionIds;
	if (new Set(confirmed).size !== confirmed.length)
		return 'Confirmed missed session IDs must be unique.';
	const inferred = input.inferredMissedSessionIds ?? [];
	if (new Set(inferred).size !== inferred.length || inferred.some((id) => confirmed.includes(id)))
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
				!missingOrMeasured(workout.estimatedTss)
		)
	)
		return 'Adaptation workout references must have unique IDs and valid prescription metadata.';
	return null;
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

/** Why a miss or a link contradicts the plan or the recordings, or null. */
function contradiction(input: AdaptivePlanInput, today: string): string | null {
	const { plan, evidence } = input;
	const recordings = evidence.recordings;
	const sessions = new Map(
		plan.weeks.flatMap((week) => week.sessions.map((session) => [session.id, session] as const))
	);
	// Recordings outside this plan can still affect load checks. Only a matching session ID
	// creates an association, and its sport must agree.
	for (const recording of recordings) {
		const linked = recording.plannedSessionId && sessions.get(recording.plannedSessionId);
		if (linked && sportId(recording.sport) !== sportId(linked.sport))
			return `Recording ${recording.id} and planned session ${linked.id} have different sports.`;
	}
	/** True when an activity was recorded for this session. */
	const recorded = (id: ID) => recordings.some((item) => item.plannedSessionId === id);
	for (const id of input.confirmedMissedSessionIds) {
		const session = sessions.get(id);
		if (!session) return `Confirmed missed session ${id} is not in plan ${plan.id}.`;
		if (session.date > today) return `Future session ${id} cannot be marked missed.`;
		if (session.status === 'completed' || session.status === 'withheld')
			return `Session ${id} is not an outstanding planned session.`;
		if (recorded(id)) return `Session ${id} cannot be both recorded and confirmed missed.`;
	}
	for (const id of input.inferredMissedSessionIds ?? []) {
		const session = sessions.get(id);
		if (!session) return `Inferred missed session ${id} is not in plan ${plan.id}.`;
		if (session.date >= today) return `Session ${id} is not over yet.`;
		if (session.status !== 'planned') return `Session ${id} is not an open planned session.`;
		if (recorded(id)) return `Session ${id} has a linked recording.`;
		// Only the coverage statement makes an absent activity mean a missed session.
		const start = dateTimestamp(session.date)!;
		if (
			typeof evidence.recordingsCompleteFrom !== 'number' ||
			start < evidence.recordingsCompleteFrom
		)
			return `Session ${id} is before your recordings are complete.`;
		// The caller's inference is checked again, not trusted. The evidence must reach back to
		// the grace window, which is why AdaptAfterMissedSessions reads from the oldest one.
		const graceEnd = addDays(session.date, MISS_GRACE_DAYS);
		if (graceEnd > today) return `Session ${id} is still inside its grace period.`;
		if (
			recordings.some(
				(item) =>
					sportId(item.sport) === sportId(session.sport) &&
					item.recordedAt >= start &&
					item.recordedAt < dateTimestamp(graceEnd)!
			)
		)
			return `Session ${id} has an activity of its sport before its grace period ended.`;
	}
	return null;
}

/** The working copy of the plan: every change goes through it and leaves its reason. */
class Schedule {
	weeks: PlanWeek[];
	readonly rules: AppliedRule[] = [];
	/** Several guardrails may touch the same prescription; its ID is reported once. */
	readonly changed = new Set<ID>();

	constructor(
		weeks: readonly PlanWeek[],
		private readonly today: string,
		private readonly workouts: readonly WorkoutReference[]
	) {
		this.weeks = [...weeks];
	}

	/** Sessions in plan order, including changes made by earlier rules. */
	get sessions(): PlannedSession[] {
		return this.weeks.flatMap((week) => week.sessions);
	}

	/** Replace sessions for which `change` returns another object, and rebuild the totals. */
	update(change: (session: PlannedSession) => PlannedSession): void {
		this.weeks = this.weeks.map((week) =>
			recalculateWeek(
				week,
				week.sessions.map((session) => {
					const next = change(session);
					if (next !== session) this.changed.add(session.id);
					return next;
				})
			)
		);
	}

	/**
	 * Downgrade one still-planned hard session without moving it or changing its ID: the
	 * longest fitting easy workout, or withheld. False means the ID was not eligible.
	 */
	replaceHardSession(id: ID, ruleId: string, explanation: string): boolean {
		const session = this.sessions.find((item) => item.id === id);
		if (!session || !isOpenHard(session)) return false;
		// A known prescription requires a comparable, no-higher estimate. A missing estimate
		// stays unknown even if a replacement supplies one.
		const replacement = this.workouts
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
			.sort((a, b) => b.minutes - a.minutes || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))[0];
		const appliedRules = [...session.appliedRules, rule(ruleId, explanation)];
		this.update((item) =>
			item.id !== id
				? item
				: !replacement
					? { ...item, status: 'withheld', appliedRules }
					: {
							...item,
							workoutId: replacement.id,
							loadMethod: comparable(item, replacement) ? item.loadMethod : 'none',
							minutes: replacement.minutes,
							intensity: 'easy',
							estimatedTss: item.estimatedTss === null ? null : replacement.estimatedTss,
							appliedRules
						}
		);
		this.rules.push(rule(ruleId, explanation));
		return true;
	}

	/** Lower up to `maximum` of these sessions in order; a breach with none left is still recorded. */
	reduceSessions(
		sessions: readonly PlannedSession[],
		maximum: number,
		ruleId: string,
		explanation: string
	): void {
		const eligible = sessions.filter(isOpenHard).slice(0, maximum);
		for (const { id } of eligible) this.replaceHardSession(id, ruleId, explanation);
		if (!eligible.length)
			this.rules.push(rule(ruleId, `${explanation} No eligible hard session remained to change.`));
	}

	/** Act on one day's hard slot, logging a no-op rather than borrowing another day's session. */
	keepDayEasy(date: string, ruleId: string, explanation: string): void {
		const day = date === this.today ? 'today' : date === addDays(this.today, 1) ? 'tomorrow' : date;
		const hard = this.sessions.find((item) => item.date === date && isOpenHard(item));
		if (hard) this.replaceHardSession(hard.id, ruleId, `${explanation} Keep ${day} easy.`);
		else this.rules.push(rule(ruleId, `${explanation} No hard session is scheduled ${day}.`));
	}

	/** Act only on today's hard slot, logging a no-op rather than borrowing another day's session. */
	keepTodayEasy(ruleId: string, explanation: string): void {
		this.keepDayEasy(this.today, ruleId, explanation);
	}
}

/**
 * Mark recorded and missed sessions. Neither short nor long rides shift future minutes, and a
 * missed session's load is not moved.
 */
function reconcile(schedule: Schedule, input: AdaptivePlanInput): void {
	const { recordings } = input.evidence;
	const confirmed = [...input.confirmedMissedSessionIds].sort();
	const inferred = [...(input.inferredMissedSessionIds ?? [])].sort();
	const recorded = new Set(recordings.map((item) => item.plannedSessionId));
	const open = schedule.sessions.filter((session) => session.status === 'planned');
	schedule.update((session) => {
		if (confirmed.includes(session.id) && (session.status !== 'missed' || session.missedBy)) {
			// The athlete's confirmation turns an inferred miss into a confirmed one.
			const missed: PlannedSession = { ...session, status: 'missed' };
			delete (missed as { missedBy?: string }).missedBy;
			return missed;
		}
		if (inferred.includes(session.id))
			return { ...session, status: 'missed', missedBy: 'coverage' };
		if (session.status === 'planned' && recorded.has(session.id))
			return { ...session, status: 'completed' };
		return session;
	});
	if (schedule.changed.size)
		schedule.rules.push(
			rule(
				'session-reconciliation',
				'Recorded linked sessions are marked completed; only explicitly confirmed missed sessions are marked missed. Absence of a recording is never treated as proof of a missed workout.'
			)
		);
	// Only newly reconciled sessions explain a duration mismatch.
	for (const session of open) {
		const recording = recordings.find((item) => item.plannedSessionId === session.id);
		const deviation =
			recording && durationDeviation(session.id, session.minutes, recording.durationMinutes);
		if (deviation) schedule.rules.push(deviation);
	}
	for (const id of confirmed)
		if (schedule.changed.has(id))
			schedule.rules.push(
				rule(
					'missed-session-no-make-up',
					`Confirmed missed session ${id} is retained as missed; its load is not moved or added to another day.`
				)
			);
	for (const id of inferred)
		schedule.rules.push(
			rule(
				'coverage-inferred-miss',
				`Session ${id} is marked missed: its day and the day after have ended with no activity of its sport, and your recordings are complete since before it. An activity that arrives later still completes it. Its load is not moved or added to another day.`
			)
		);
}

/**
 * Apply one 15% cut for every load rule that fired, to the first upcoming week with planned
 * sessions and a known TSS budget. The current partial week is skipped, and a week without a
 * budget is looked past: it cannot be scaled, while a later one still can.
 */
function reduceNextWeek(
	schedule: Schedule,
	breaches: readonly GuardrailFinding[],
	today: string
): void {
	const next = schedule.weeks.find(
		(week) =>
			week.startDate > today &&
			week.sessions.some((session) => session.status === 'planned') &&
			weekLoads(week).some((load) => load.targetTss !== null)
	);
	const reasons = breaches.map((item) => item.explanation).join(' ');
	schedule.rules.push(...breaches.map((item) => rule(item.ruleId, item.explanation)));
	if (!next) {
		schedule.rules.push(
			rule(
				'guardrail-weekly-load-reduction-unavailable',
				`${reasons} No upcoming microcycle with a known TSS budget is available to reduce.`
			)
		);
		return;
	}
	// The same recordings are checked again after every activity, check-in and reading. A week
	// keeps the one cut it has instead of losing another 15% each time.
	if (next.appliedRules.some(({ id }) => id === 'guardrail-weekly-load-reduction')) {
		schedule.rules.push(
			rule(
				'guardrail-weekly-load-reduction',
				`${reasons} The next microcycle already has its 15% reduction; it is not cut again.`
			)
		);
		return;
	}
	// One trigger scales every known sport target, without summing unlike methods. The week
	// records the cut, so a later replan keeps it as saved.
	const sportLoads = weekLoads(next).map((load) => ({
		...load,
		targetTss: load.targetTss === null ? null : Math.floor(load.targetTss * WEEKLY_LOAD_REDUCTION)
	}));
	schedule.weeks = schedule.weeks.map((week) =>
		week.id !== next.id
			? week
			: {
					...week,
					targetTss: sportLoads.length === 1 ? sportLoads[0]!.targetTss : null,
					sportLoads,
					appliedRules: [
						...week.appliedRules,
						rule(
							'guardrail-weekly-load-reduction',
							`${reasons} Reduce this microcycle's TSS budget by 15%.`
						)
					]
				}
	);
	/** The week as it is now, after the changes so far. */
	const current = () => schedule.weeks.find((week) => week.id === next.id)!;
	schedule.reduceSessions(
		current().sessions,
		1,
		'guardrail-weekly-load-reduction',
		`${reasons} Reduce next-microcycle TSS budget by 15% and remove one hard session.`
	);
	// Then enforce each remaining known ceiling separately, reading the totals again after
	// every change to avoid overcutting.
	for (const budget of sportLoads) {
		/** True while the week still asks more than allowed. */
		const over = () =>
			weekLoads(current()).some(
				(load) =>
					load.sport === budget.sport &&
					load.targetTss !== null &&
					load.scheduledTss !== null &&
					load.scheduledTss > load.targetTss
			);
		while (over()) {
			const open = current().sessions.filter(
				(session) => session.status === 'planned' && comparable(session, budget)
			);
			const hard = open.find(isOpenHard);
			if (hard) {
				schedule.replaceHardSession(
					hard.id,
					'guardrail-weekly-load-reduction',
					'Reduce scheduled load to the lower next-microcycle TSS budget; do not move removed load to another day.'
				);
				continue;
			}
			// Without a hard option, withhold whole sessions by descending load. Completed work
			// is never undone.
			const heaviest = open.sort(
				(a, b) =>
					(b.estimatedTss ?? 0) - (a.estimatedTss ?? 0) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)
			)[0];
			if (!heaviest) break;
			const reason = rule(
				'guardrail-weekly-load-reduction',
				'Withhold the next highest-load session to meet the reduced weekly TSS budget; do not move it to another day.'
			);
			schedule.update((session) =>
				session.id === heaviest.id
					? { ...session, status: 'withheld', appliedRules: [...session.appliedRules, reason] }
					: session
			);
		}
	}
}

/**
 * Lower the next two hard sessions after a zone-mix breach. The same seven days are checked
 * again after every activity, so sessions it already lowered count towards the two.
 */
function easeMix(schedule: Schedule, finding: GuardrailFinding, today: string): void {
	const ahead = schedule.sessions.filter((session) => session.date >= today);
	const lowered = ahead.filter((session) =>
		session.appliedRules.some(({ id }) => id === finding.ruleId)
	).length;
	if (lowered >= 2)
		schedule.rules.push(
			rule(
				finding.ruleId,
				`${finding.explanation} The next two hard sessions were already lowered.`
			)
		);
	else
		schedule.reduceSessions(
			ahead,
			2 - lowered,
			'guardrail-polarization-breach',
			`${finding.explanation} Lower up to the next two hard sessions by using an existing easy workout or withholding the session.`
		);
}

/**
 * Check adjacent hard dates across sport and week boundaries after all reductions. A conflict
 * is resolved at the later slot, never by moving it, and an eased session no longer constrains
 * the ones that follow. A pair the athlete made by moving or adding a workout stays as it is:
 * the coach only names the rule.
 */
function spaceHardSessions(schedule: Schedule, today: string): void {
	const kept = new Set<ID>();
	for (;;) {
		const hard = schedule.sessions
			.filter((session) => session.date >= today && isOpenHard(session))
			.sort((a, b) => a.date.localeCompare(b.date));
		const at = hard.findIndex(
			(session, index) =>
				index > 0 && !kept.has(session.id) && daysBetween(hard[index - 1]!.date, session.date) < 2
		);
		if (at < 0) return;
		const conflict = hard[at]!;
		if (placedByAthlete(conflict) || placedByAthlete(hard[at - 1]!)) {
			kept.add(conflict.id);
			schedule.rules.push(
				rule(
					'guardrail-hard-spacing',
					`The hard sessions on ${hard[at - 1]!.date} and ${conflict.date} are less than two calendar days apart. The athlete put them there, so they stay.`
				)
			);
			continue;
		}
		schedule.replaceHardSession(
			conflict.id,
			'guardrail-hard-spacing',
			'Preserve at least two calendar days between remaining planned hard sessions.'
		);
	}
}

/** Whether totals or budgets moved; reasons alone belong in the audit, not in a new revision. */
const totalsChanged = (before: PlanWeek | undefined, after: PlanWeek): boolean =>
	after.targetTss !== before?.targetTss ||
	after.scheduledMinutes !== before?.scheduledMinutes ||
	after.scheduledTss !== before?.scheduledTss ||
	!!after.sportLoads?.some(
		(load, index) =>
			load.targetTss !== before?.sportLoads?.[index]?.targetTss ||
			load.scheduledTss !== before?.sportLoads?.[index]?.scheduledTss
	);

/**
 * Propose a revision for AdaptAfterMissedSessions without mutating the saved plan. Reconcile
 * explicit links and misses, then let each guardrail reduce work in place on the calendar.
 * Contradictory associations fail the request; missing evidence never confirms a miss.
 */
export function adaptPlan(input: AdaptivePlanInput): Result<AdaptivePlanResult> {
	const invalid = validate(input);
	if (invalid) return err(invalid);
	const { plan, evidence, at } = input;
	const calendar = planCalendar(plan, at);
	if (!calendar.ok) return calendar;
	const { today } = calendar.value;
	const conflict = contradiction(input, today);
	if (conflict) return err(conflict);

	// Guardrails compare with the original prescription, not the schedule under construction.
	const findings = evaluateGuardrails({ plan, evidence, at, calendar: calendar.value });
	const schedule = new Schedule(
		plan.weeks.map((w) => recalculateWeek(w, w.sessions)),
		today,
		input.workouts
	);
	reconcile(schedule, input);
	const goalLoadOnly = plan.planningMode === 'goal-directed';
	const breaches = findings.filter(
		({ outcome, ruleId }) => outcome === 'breach' && (!goalLoadOnly || GOAL_LOAD_RULES.has(ruleId))
	);
	// All daily findings share one goal target, so several breaches cannot cascade into
	// ease-and-then-ease-again changes on consecutive days. A measured breach today puts
	// that target tomorrow; otherwise the first open hard slot today or tomorrow is used.
	const goalDay = goalLoadOnly
		? breaches.some(({ scope }) => scope === 'next-day')
			? addDays(today, 1)
			: schedule.sessions
					.filter(
						(session) =>
							(session.date === today || session.date === addDays(today, 1)) && isOpenHard(session)
					)
					.sort((a, b) => a.date.localeCompare(b.date))[0]?.date
		: undefined;
	for (const finding of breaches) {
		if (goalLoadOnly) {
			if ((finding.scope === 'today' || finding.scope === 'next-day') && goalDay)
				schedule.keepDayEasy(goalDay, finding.ruleId, finding.explanation);
		} else {
			if (finding.scope === 'today') schedule.keepTodayEasy(finding.ruleId, finding.explanation);
			if (finding.scope === 'next-day')
				schedule.keepDayEasy(addDays(today, 1), finding.ruleId, finding.explanation);
			if (finding.scope === 'mix') easeMix(schedule, finding, today);
		}
	}
	const loadBreaches = breaches.filter(({ scope }) => scope === 'next-week');
	if (loadBreaches.length) reduceNextWeek(schedule, loadBreaches, today);
	if (!goalLoadOnly) {
		spaceHardSessions(schedule, today);
		// Figures without a limit go into the audit and change nothing.
		for (const { outcome, ruleId, explanation } of findings)
			if (outcome === 'info') schedule.rules.push(rule(ruleId, explanation));

		if (plan.weeks.some((week) => week.phase === 'taper' && week.endDate >= today))
			schedule.rules.push(
				rule(
					'taper-integrity',
					'Adaptation does not add or move sessions during taper; any guardrail action only maintains or reduces the existing taper load.'
				)
			);
		schedule.rules.push(
			rule(
				'ramp-rate',
				'Adaptation adds no sessions or training load; missed work is not redistributed and all changes preserve the existing ramp ceiling.'
			)
		);
	}

	const { weeks, changed } = schedule;
	const revised =
		changed.size > 0 || weeks.some((week, index) => totalsChanged(plan.weeks[index], week));
	if (
		goalLoadOnly &&
		weeks
			.flatMap((week) => week.sessions)
			.some((session) => changed.has(session.id) && goalLoadAdapted(session))
	)
		schedule.rules.push(
			rule(
				'goal-load-adaptation',
				'Daily load eased the next hard goal session; other goal warnings remain read-only and later replans preserve this reduction.'
			)
		);
	return ok({
		plan: {
			...plan,
			revision: plan.revision + (revised ? 1 : 0),
			weeks,
			workoutIds: [
				...new Set(weeks.flatMap((week) => week.sessions.map((session) => session.workoutId)))
			].sort()
		},
		appliedRules: schedule.rules,
		unavailableRules: findings
			.filter(
				({ outcome, ruleId }) =>
					outcome === 'unavailable' && (!goalLoadOnly || GOAL_LOAD_AUDIT_RULES.has(ruleId))
			)
			.map(({ ruleId, explanation }) => rule(ruleId, explanation)),
		missedSessionIds: [
			...input.confirmedMissedSessionIds,
			...(input.inferredMissedSessionIds ?? [])
		].sort(),
		changedSessionIds: [...changed].sort()
	});
}
