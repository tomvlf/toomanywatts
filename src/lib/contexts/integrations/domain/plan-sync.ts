// SPDX-License-Identifier: Apache-2.0
/**
 * @file The pure codec between the coach's plan and the calendar events pushed to Intervals.icu:
 * the external ID scheme, the per-plan manifest payload, the mapping from plan sessions to event
 * drafts, stale-event detection and the draft for importing a plan back. Pure functions only, no
 * I/O; remote data is untrusted and is validated field by field.
 *
 * Why a manifest: Intervals.icu overwrites the description of an event when a workout file is
 * attached (it generates one from the workout) and clears the workout steps when a description is
 * updated without a file (verified against the real API on 2026-12-28). So the plan payload rides
 * in the description of one NOTE-category manifest event per plan, which carries no file and keeps
 * its description; session events keep their stable external IDs and their workout files.
 */

import { err, ok, type ID, type Result } from '$lib/shared-kernel/types';
import type { SportId } from '$lib/shared-kernel/sports';
import { isValidCalendarDay } from '$lib/shared-kernel/calendar-core';
import { addDays, localDay, type Day } from './history';

/** Prefix of the external ID every plan event carries, so only our own events are ever written. */
export const PLAN_EXTERNAL_PREFIX = 'toomanywatts:plan:';

/** Suffix of the manifest event's external ID; session events use `:session:<id>` instead. */
export const PLAN_MANIFEST_SUFFIX = ':manifest';

/**
 * The external ID of one session's event: `toomanywatts:plan:<planId>:session:<sessionId>`. It
 * keeps the original plan and session ids, so a re-push from a new instance updates the same
 * remote events instead of duplicating them.
 */
export function planExternalId(planId: ID, sessionId: ID): string {
	return `${PLAN_EXTERNAL_PREFIX}${planId}:session:${sessionId}`;
}

/** The external ID of the plan's manifest event: `toomanywatts:plan:<planId>:manifest`. */
export function planManifestExternalId(planId: ID): string {
	return `${PLAN_EXTERNAL_PREFIX}${planId}${PLAN_MANIFEST_SUFFIX}`;
}

/** What stands between the plan and the session in a session event's external ID. */
const SESSION_MARK = ':session:';

/**
 * The plans with sessions on the calendar from today on that this device did not put there: a
 * plan made on another device of the athlete. A plan whose sessions are all over does not count.
 */
export function plansFromElsewhere(
	events: readonly { externalId: string | null; day: Day }[],
	ours: ReadonlySet<ID>,
	today: Day
): ReadonlySet<ID> {
	const plans = events.flatMap(({ externalId, day }) => {
		const id = day >= today && externalId ? planOfExternalId(externalId) : null;
		return id && !isManifestExternalId(externalId!) && !ours.has(id) ? [id] : [];
	});
	return new Set(plans);
}

/** The plan an external ID of ours names; null for any other event. */
export function planOfExternalId(externalId: string): ID | null {
	if (!externalId.startsWith(PLAN_EXTERNAL_PREFIX)) return null;
	const rest = externalId.slice(PLAN_EXTERNAL_PREFIX.length);
	const session = rest.indexOf(SESSION_MARK);
	if (session > 0) return rest.slice(0, session);
	return rest.endsWith(PLAN_MANIFEST_SUFFIX) ? rest.slice(0, -PLAN_MANIFEST_SUFFIX.length) : null;
}

/** Whether an external ID names a plan manifest event. */
export function isManifestExternalId(externalId: string): boolean {
	return externalId.startsWith(PLAN_EXTERNAL_PREFIX) && externalId.endsWith(PLAN_MANIFEST_SUFFIX);
}

/** How far back a plan sync reads remote events, in days. */
export const PLAN_SYNC_DAYS_BACK = 31;
/** How far ahead a plan sync reads remote events, in days. */
export const PLAN_SYNC_DAYS_AHEAD = 370;
/**
 * How far back an import reads NOTE events for a plan manifest, in days. The manifest is dated at
 * its last push, and an unchanged plan is never re-pushed, so it can be arbitrarily old; a year
 * back covers the common "new phone months later" case. The push window stays PLAN_SYNC_DAYS_BACK.
 */
export const PLAN_MANIFEST_DAYS_BACK = 370;

/** The earlier of two calendar days. */
const earlierDay = (a: Day, b: Day): Day => (a < b ? a : b);
/** The later of two calendar days. */
const laterDay = (a: Day, b: Day): Day => (a < b ? b : a);

/**
 * The date window a delete listing must cover so no pushed event is missed. The standard window
 * slides with today and would lose anything older than PLAN_SYNC_DAYS_BACK: the manifest is dated
 * at its last push and session events age, so a reset would leave them on the calendar forever.
 * The window therefore also reaches the marker's recorded event days, and is never narrower than
 * the standard window. A marker saved before those fields existed falls back to its last push day
 * (the manifest's date), reaching PLAN_MANIFEST_DAYS_BACK back.
 */
export function planDeleteWindow(
	today: Day,
	marker: { syncedAt: number; oldestDay?: Day; newestDay?: Day } | null
): { oldest: Day; newest: Day } {
	const oldest = addDays(today, -PLAN_SYNC_DAYS_BACK);
	const newest = addDays(today, PLAN_SYNC_DAYS_AHEAD);
	if (!marker) return { oldest, newest };
	const reachedBack =
		marker.oldestDay ??
		earlierDay(addDays(today, -PLAN_MANIFEST_DAYS_BACK), localDay(marker.syncedAt));
	return {
		oldest: earlierDay(reachedBack, oldest),
		newest: laterDay(marker.newestDay ?? newest, newest)
	};
}

/**
 * The day range one push wrote its events with, kept in the marker so later delete listings stay
 * anchored to it. `today` is included so a push without events still records a valid range.
 */
export function eventDayRange(
	today: Day,
	days: readonly Day[]
): { oldestDay: Day; newestDay: Day } {
	return {
		oldestDay: days.reduce(earlierDay, today),
		newestDay: days.reduce(laterDay, today)
	};
}

/** Every phase a plan moves through; also validates untrusted manifest data. */
const PHASES = ['base', 'build', 'peak', 'taper', 'recovery'] as const;
/** The training phases a plan moves through towards its goal; mirrored from the coaching glossary. */
export type Phase = (typeof PHASES)[number];

/** Every periodization scheme; also validates untrusted manifest data. */
const PERIODIZATIONS = ['linear', 'block', 'reverse-linear', 'polarized', 'pyramidal'] as const;
/** Selects a sequence of training purposes; mirrored from the coaching glossary. */
export type Periodization = (typeof PERIODIZATIONS)[number];

/** One session as it travels inside a manifest payload: the workout title resolved at push time. */
export type PlanSyncSession = Readonly<{
	/** The unique name of the session. */
	id: ID;
	/** The day, `YYYY-MM-DD`. */
	date: Day;
	/** The workout the session references. */
	workoutId: ID;
	/** The workout's title, resolved from the catalog at push time. */
	workoutName: string;
	/** The sport; a manifest always carries one explicitly. */
	sport: SportId;
	/** Planned minutes. */
	minutes: number;
	/** Prescribed metres when every step has a distance; null when unknown. */
	distanceM?: number | null;
	/** Easy or hard. */
	intensity: 'easy' | 'hard';
	/** The phase of the plan at this session. */
	phase: Phase;
	/** The training load it should give; null when unknown, never 0. */
	estimatedTss: number | null;
}>;

/**
 * One session of the coach's plan as the sync reads it from coaching. The workout title is not
 * part of it — coaching stores only the workout id — so `planToEvents` resolves the title from
 * the catalog and skips the session when it is unknown, rather than fabricating a name.
 */
export type PlanSyncSessionDraft = Readonly<{
	/** The unique name of the session. */
	id: ID;
	/** The day, `YYYY-MM-DD`. */
	date: Day;
	/** The workout the session references. */
	workoutId: ID;
	/** The sport; absent legacy data means ride. */
	sport: SportId;
	/** Planned minutes. */
	minutes: number;
	/** Prescribed metres when every step has a distance; null when unknown. */
	distanceM?: number | null;
	/** Easy or hard. */
	intensity: 'easy' | 'hard';
	/** The phase of the plan at this session. */
	phase: Phase;
	/** The training load it should give; null when unknown. */
	estimatedTss: number | null;
	/** What became of it; only 'planned' sessions are synced. */
	status: 'planned' | 'completed' | 'missed' | 'withheld';
}>;

/**
 * What the push needs from coaching, declared here so this context never imports coaching
 * internals: the plan-level fields plus its sessions.
 */
export type PlanSyncDto = Readonly<{
	/** The unique name of the plan. */
	id: ID;
	/** Goes up by one with every change. */
	revision: number;
	/** The goal the plan trains towards. */
	goal: Readonly<{
		/** The unique name of the goal event. */
		id: ID;
		/** The name of the goal event. */
		name: string;
		/** The day of the goal event, `YYYY-MM-DD`. */
		date: Day;
		/** The priority of the goal event. */
		priority: 'A' | 'B' | 'C';
	}>;
	/** The first day of the plan. */
	startDate: Day;
	/** The starting phase of the plan. */
	phase: Phase;
	/** How the season builds up. */
	periodization: Periodization;
	/** When the plan was generated, in Unix milliseconds. */
	generatedAt: number;
	/** The sessions to sync, in date order. */
	sessions: readonly PlanSyncSessionDraft[];
}>;

/** The calendar categories a plan event can be pushed with. */
export type PlanEventCategory = 'WORKOUT' | 'NOTE';

/** One calendar event to push to Intervals.icu; the gateway maps it to the API's field names. */
export type PlannedEventDraft = Readonly<{
	/** The external ID the event is upserted by. */
	externalId: string;
	/** The API category; WORKOUT for sessions, NOTE for the manifest. Defaults to WORKOUT. */
	category?: PlanEventCategory;
	/** The day of the event, `YYYY-MM-DD`. */
	day: Day;
	/** The event title: the workout's title, never fabricated. */
	name: string;
	/** The Intervals.icu activity type, such as Ride or Run; null when unknown. */
	type: string | null;
	/** How long it should take, in seconds; null when unknown. */
	movingSeconds: number | null;
	/** Prescribed distance in metres; null when the workout does not state it. */
	distanceM?: number | null;
	/** The training load it should give; null when unknown, never 0. */
	load: number | null;
	/** The human-readable description; session events may omit it when a file replaces it. */
	description?: string;
	/** The workout file name to attach, when one was encoded. */
	filename?: string;
	/** The workout file contents to attach, when one was encoded. */
	fileContents?: string;
}>;

/**
 * The manifest payload: the plan-level fields — everything of PlanSyncDto except its sessions —
 * plus every pushed session in full. Written as one JSON document into the manifest event's
 * description, which persists because the manifest carries no workout file.
 */
export type PlanManifestPayload = Readonly<{
	/** The manifest format version; only 1 is understood. */
	v: 1;
	/** The plan-level fields. */
	plan: Omit<PlanSyncDto, 'sessions'>;
	/** The pushed sessions, in event order. */
	sessions: readonly PlanSyncSession[];
}>;

/** One session of an imported plan, as the manifest had it, with the status the import assigns. */
export type ImportedSession = Readonly<{
	/** The unique name of the session, kept from the remote plan. */
	id: ID;
	/** The day, `YYYY-MM-DD`. */
	date: Day;
	/** The workout the session references. */
	workoutId: ID;
	/** The workout's title as it was pushed. */
	workoutName: string;
	/** The sport. */
	sport: SportId;
	/** Planned minutes. */
	minutes: number;
	/** Prescribed metres when every step has a distance; null when unknown. */
	distanceM?: number | null;
	/** Easy or hard. */
	intensity: 'easy' | 'hard';
	/** The phase of the plan at this session. */
	phase: Phase;
	/** The training load it should give; null when unknown. */
	estimatedTss: number | null;
	/** Every imported session is planned: a manifest carries no other status. */
	status: 'planned';
}>;

/**
 * The draft for importing a plan back from Intervals.icu. It carries the plan-level data and the
 * sessions exactly as the manifest had them, plus the remote revision and the import time.
 * Coaching owns the PlanWeek semantics and builds the weeks, the missing evidence and the low
 * confidence from this draft.
 */
export type ImportedPlanDraft = Readonly<{
	/** The original plan id, kept so a re-push updates the same remote events. */
	planId: ID;
	/** The revision the plan had on the remote; the local revision restarts at 1 in coaching. */
	remoteRevision: number;
	/** When this import happened, in Unix milliseconds. */
	importedAt: number;
	/** The goal, kept from the remote plan. */
	goal: PlanSyncDto['goal'];
	/** The first day of the plan. */
	startDate: Day;
	/** The starting phase of the plan. */
	phase: Phase;
	/** How the season builds up. */
	periodization: Periodization;
	/** When the plan was generated on the remote, in Unix milliseconds. */
	generatedAt: number;
	/** The sessions, deduped by id and ordered by day; every one of them is 'planned'. */
	sessions: readonly ImportedSession[];
}>;

/**
 * The manifest JSON document: one line, keys in a fixed insertion order, so the same input is
 * byte-identical every time. A null `estimatedTss` is written as `null`, never 0.
 */
export function encodeManifestPayload(
	plan: PlanSyncDto,
	sessions: readonly PlanSyncSession[]
): string {
	const payload: PlanManifestPayload = {
		v: 1,
		plan: {
			id: plan.id,
			revision: plan.revision,
			goal: {
				id: plan.goal.id,
				name: plan.goal.name,
				date: plan.goal.date,
				priority: plan.goal.priority
			},
			startDate: plan.startDate,
			phase: plan.phase,
			periodization: plan.periodization,
			generatedAt: plan.generatedAt
		},
		sessions: sessions.map((session) => ({
			id: session.id,
			date: session.date,
			workoutId: session.workoutId,
			workoutName: session.workoutName,
			sport: session.sport,
			minutes: session.minutes,
			// Only when known: another payload would push every ride and run once more.
			...(session.distanceM != null && { distanceM: session.distanceM }),
			intensity: session.intensity,
			phase: session.phase,
			estimatedTss: session.estimatedTss
		}))
	};
	return JSON.stringify(payload);
}

/** Whether a value is a non-empty string, as ids and names must be. */
function isText(value: unknown): value is string {
	return typeof value === 'string' && value.length > 0;
}

/** Whether a value is a finite number of at least `min`. */
function isNumberAtLeast(value: unknown, min: number): value is number {
	return typeof value === 'number' && Number.isFinite(value) && value >= min;
}

/** Whether a value is a strictly positive finite number, as minutes must be. */
function isPositiveNumber(value: unknown): value is number {
	return typeof value === 'number' && Number.isFinite(value) && value > 0;
}

/** Whether a value is a positive integer, as a revision must be. */
function isPositiveInteger(value: unknown): value is number {
	return typeof value === 'number' && Number.isInteger(value) && value >= 1;
}

/** Whether a value is one of the known phases. */
function isPhase(value: unknown): value is Phase {
	return typeof value === 'string' && PHASES.some((phase) => phase === value);
}

/** Whether a value is one of the known periodization schemes. */
function isPeriodization(value: unknown): value is Periodization {
	return (
		typeof value === 'string' && PERIODIZATIONS.some((periodization) => periodization === value)
	);
}

/** Whether a value is a real `YYYY-MM-DD` day; total, so untrusted input never throws. */
function isDay(value: unknown): value is Day {
	return typeof value === 'string' && isValidCalendarDay(value);
}

/** Validate one session of a manifest payload, or return the reason it is malformed. */
function parseSession(value: unknown): Result<PlanSyncSession> {
	if (typeof value !== 'object' || value === null)
		return err('The manifest has a session that is not an object.');
	const s = value as Record<string, unknown>;
	const {
		id,
		date,
		workoutId,
		workoutName,
		sport,
		minutes,
		distanceM,
		intensity,
		phase,
		estimatedTss
	} = s;
	if (!isText(id)) return err('The manifest has a session with an invalid id.');
	if (!isDay(date)) return err(`The manifest session ${id} has an invalid date.`);
	if (!isText(workoutId)) return err(`The manifest session ${id} has an invalid workout id.`);
	if (!isText(workoutName)) return err(`The manifest session ${id} has an invalid workout name.`);
	if (!isText(sport)) return err(`The manifest session ${id} has an invalid sport.`);
	if (!isPositiveNumber(minutes)) return err(`The manifest session ${id} has invalid minutes.`);
	if (distanceM !== undefined && distanceM !== null && !isNumberAtLeast(distanceM, 0))
		return err(`The manifest session ${id} has an invalid distance.`);
	if (intensity !== 'easy' && intensity !== 'hard')
		return err(`The manifest session ${id} has an invalid intensity.`);
	if (!isPhase(phase)) return err(`The manifest session ${id} has an invalid phase.`);
	if (estimatedTss !== null && !isNumberAtLeast(estimatedTss, 0))
		return err(`The manifest session ${id} has an invalid estimated load.`);
	return ok({
		id,
		date,
		workoutId,
		workoutName,
		sport,
		minutes,
		...(distanceM !== undefined && { distanceM }),
		intensity,
		phase,
		estimatedTss
	});
}

/**
 * Parses the manifest payload of one NOTE event's description. Null input yields `ok(null)`; a
 * document that is not valid JSON, an unsupported version or any invalid field yields `err` with
 * the reason, so an import can count and report it instead of dropping it silently. Every field
 * is validated, and unknown extra keys are ignored.
 */
export function parseManifestPayload(
	description: string | null
): Result<PlanManifestPayload | null> {
	if (description === null) return ok(null);
	let payload: unknown;
	try {
		payload = JSON.parse(description);
	} catch {
		return err('The plan manifest does not contain valid JSON.');
	}
	if (typeof payload !== 'object' || payload === null || Array.isArray(payload))
		return err('The plan manifest is not a JSON object.');
	const { v, plan, sessions } = payload as Record<string, unknown>;
	if (v !== 1) return err(`Unsupported plan manifest version: ${JSON.stringify(v)}.`);
	if (typeof plan !== 'object' || plan === null || Array.isArray(plan))
		return err('The plan manifest carries no plan.');
	const p = plan as Record<string, unknown>;
	const { id, revision, goal, startDate, phase, periodization, generatedAt } = p;
	if (!isText(id)) return err('The plan manifest has an invalid plan id.');
	if (!isPositiveInteger(revision)) return err('The plan manifest has an invalid plan revision.');
	if (typeof goal !== 'object' || goal === null || Array.isArray(goal))
		return err('The plan manifest has no goal.');
	const g = goal as Record<string, unknown>;
	const { id: goalId, name: goalName, date: goalDate, priority } = g;
	if (!isText(goalId)) return err('The plan manifest has an invalid goal id.');
	if (!isText(goalName)) return err('The plan manifest has an invalid goal name.');
	if (!isDay(goalDate)) return err('The plan manifest has an invalid goal date.');
	if (priority !== 'A' && priority !== 'B' && priority !== 'C')
		return err('The plan manifest has an invalid goal priority.');
	if (!isDay(startDate)) return err('The plan manifest has an invalid start date.');
	if (!isPhase(phase)) return err('The plan manifest has an invalid plan phase.');
	if (!isPeriodization(periodization))
		return err('The plan manifest has an invalid periodization.');
	if (!isNumberAtLeast(generatedAt, 0))
		return err('The plan manifest has an invalid generation time.');
	if (!Array.isArray(sessions)) return err('The plan manifest carries no sessions list.');
	const parsed = sessions.map(parseSession);
	const failed = parsed.find((result) => !result.ok);
	if (failed && !failed.ok) return failed;
	return ok({
		v: 1,
		plan: {
			id,
			revision,
			goal: { id: goalId, name: goalName, date: goalDate, priority },
			startDate,
			phase,
			periodization,
			generatedAt
		},
		sessions: parsed.map((result) => (result as { ok: true; value: PlanSyncSession }).value)
	});
}

/**
 * The newest manifest of several: latest `generatedAt` first, because creation time is comparable
 * across different plans while revision counters are per-plan and must never rank one plan against
 * another (a superseded plan at revision 50 must not beat its replacement at revision 1). Revision
 * breaks exact generation-time ties; full ties keep the first in input order. Null when empty.
 */
export function newestManifest(
	payloads: readonly PlanManifestPayload[]
): PlanManifestPayload | null {
	let best: PlanManifestPayload | null = null;
	for (const payload of payloads) {
		if (
			best === null ||
			payload.plan.generatedAt > best.plan.generatedAt ||
			(payload.plan.generatedAt === best.plan.generatedAt &&
				payload.plan.revision > best.plan.revision)
		)
			best = payload;
	}
	return best;
}

/**
 * Rebuilds the import draft from one manifest payload: sessions deduped by id (first keeps),
 * every imported session 'planned', ordered by day then id. Coaching builds the weeks from these
 * sessions — this file deliberately does not reconstruct them.
 */
export function manifestToPlanDraft(
	payload: PlanManifestPayload,
	importedAt: number
): ImportedPlanDraft {
	const seen = new Set<ID>();
	const sessions: ImportedSession[] = [];
	for (const session of payload.sessions) {
		if (seen.has(session.id)) continue;
		seen.add(session.id);
		sessions.push({ ...session, status: 'planned' });
	}
	sessions.sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id));
	return {
		planId: payload.plan.id,
		remoteRevision: payload.plan.revision,
		importedAt,
		goal: payload.plan.goal,
		startDate: payload.plan.startDate,
		phase: payload.plan.phase,
		periodization: payload.plan.periodization,
		generatedAt: payload.plan.generatedAt,
		sessions
	};
}

/** The human-readable line of a session event: what the plan is, and that edits are overwritten. */
function descriptionLine(plan: PlanSyncDto, session: PlanSyncSessionDraft): string {
	return `Too Many Watts coach plan "${plan.goal.name}" — ${session.phase} phase, ${session.intensity} session. Synced from TMW; edits here are overwritten on the next sync.`;
}

/** The Intervals.icu activity type each planned sport becomes; another sport is not sent. */
const EVENT_TYPES: Readonly<Record<string, string>> = {
	ride: 'Ride',
	run: 'Run',
	swim: 'Swim',
	row: 'Rowing'
};

/**
 * Maps a plan to the calendar events to push. Only sessions that are still planned, dated today
 * or later, and in a sport with an event mapping are kept; every other session is
 * skipped with a reason, and a session whose workout has no known title is skipped too, because
 * a name is never fabricated. Each kept event carries the human-readable line in its description
 * (Intervals.icu replaces it with a workout-generated one when a file is attached — the manifest
 * carries the import payload, not the session descriptions). Also returns the marked sessions in
 * event order for the manifest payload, and the external IDs of `deferred` sessions: sessions that
 * passed every filter but whose workout title is unknown locally. Their existing remote events
 * must be left untouched — a local read failure is never a reason to delete remote data.
 */
export function planToEvents(
	plan: PlanSyncDto,
	workoutNames: ReadonlyMap<ID, string>,
	today: Day,
	distances: ReadonlyMap<ID, number> = new Map()
): {
	events: PlannedEventDraft[];
	skipped: string[];
	sessions: PlanSyncSession[];
	deferred: string[];
} {
	const events: PlannedEventDraft[] = [];
	const skipped: string[] = [];
	const sessions: PlanSyncSession[] = [];
	const deferred: string[] = [];
	for (const session of plan.sessions) {
		if (session.status !== 'planned') {
			skipped.push(
				`Session ${session.id} on ${session.date}: status is "${session.status}"; only planned sessions are synced.`
			);
			continue;
		}
		if (session.date < today) {
			skipped.push(
				`Session ${session.id} on ${session.date}: before today (${today}); only today or later is synced.`
			);
			continue;
		}
		const type = EVENT_TYPES[session.sport];
		if (!type) {
			skipped.push(
				`Session ${session.id} on ${session.date}: sport "${session.sport}" is not synced; only ride, run, swim and row are.`
			);
			continue;
		}
		const name = workoutNames.get(session.workoutId);
		if (name === undefined) {
			skipped.push(
				`Session ${session.id} on ${session.date}: workout "${session.workoutId}" has no known title; a name is never fabricated.`
			);
			deferred.push(planExternalId(plan.id, session.id));
			continue;
		}
		const distanceM = distances.get(session.workoutId);
		const marked: PlanSyncSession = {
			id: session.id,
			date: session.date,
			workoutId: session.workoutId,
			workoutName: name,
			sport: session.sport,
			minutes: session.minutes,
			...(distanceM != null && { distanceM }),
			intensity: session.intensity,
			phase: session.phase,
			estimatedTss: session.estimatedTss
		};
		sessions.push(marked);
		events.push({
			externalId: planExternalId(plan.id, session.id),
			day: session.date,
			name,
			type,
			movingSeconds: session.minutes * 60,
			distanceM: distanceM ?? null,
			load: session.estimatedTss,
			description: descriptionLine(plan, session)
		});
	}
	return { events, skipped, sessions, deferred };
}

/**
 * The ids of remote events that carry our plan prefix but whose external ID is not in the desired
 * set, so the use case can delete them — stale session events and stale manifests alike. Events
 * with any other external ID — including the athlete's own — are never returned, and a null
 * external ID is never ours. The cap of 20 deletes per run is the use case's concern, not this
 * function's.
 */
export function staleRemoteIds(
	remote: readonly { id: string; externalId: string | null }[],
	desired: ReadonlySet<string>
): string[] {
	return remote
		.filter(
			(event) =>
				event.externalId !== null &&
				event.externalId.startsWith(PLAN_EXTERNAL_PREFIX) &&
				!desired.has(event.externalId)
		)
		.map((event) => event.id);
}
