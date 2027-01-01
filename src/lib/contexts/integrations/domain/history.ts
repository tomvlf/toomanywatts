// SPDX-License-Identifier: Apache-2.0
/**
 * @file Cuts a long history into stretches of a month, and remembers how far the import got.
 */

import { addDaysToCalendarDay as addDays } from '$lib/shared-kernel/calendar-core';
import type { SportId } from '$lib/shared-kernel/sports';
import type { ActivityKind } from '$lib/shared-kernel/activity-kind';
import { activityIdentities, activityIdentity } from '$lib/shared-kernel/activity-identity';
import { localActivityId } from './model';

export { addDays };

/** A calendar day as Intervals.icu takes it: `YYYY-MM-DD` in the athlete's local time. */
export type Day = string;

/**
 * One import request covers at most this many days, so a long history arrives in steps.
 * Widened from 31 to 90 on 2026-12-31 (sync efficiency): the developer confirmed on the
 * forum that any oldest/newest range works, and a window's reply stays small because the
 * import reads only a few fields. A window that comes back suspiciously full is halved by
 * the import (TRUNCATION_ROWS), so an undocumented server row cap cannot silently truncate.
 */
export const WINDOW_DAYS = 90;
/** A list reply with this many rows may be truncated by a server row cap: halve the window. */
export const TRUNCATION_ROWS = 50;
/** A window never shrinks below this many days while splitting. */
export const MIN_WINDOW_DAYS = 7;
/** At most this many activity files one bulk download request asks for. */
export const FIT_FILE_BATCH = 50;
/** A finished import looks this far back again next time, for activities that synced late. */
export const RECHECK_DAYS = 7;
/**
 * Where a full history import starts when the oldest-activity probe failed: the year
 * Intervals.icu launched. Windows before the athlete's first activity cost one list request
 * each; the import saves its progress and resumes within the daily request budget.
 */
export const FULL_HISTORY_FALLBACK_DAY: Day = '2015-01-01';

/** What a calendar day looks like as text. */
const DAY = /^\d{4}-\d{2}-\d{2}$/;

/** Whether a string is a real calendar day as `YYYY-MM-DD`. */
export const isDay = (value: string): value is Day =>
	DAY.test(value) && new Date(`${value}T00:00:00Z`).toISOString().startsWith(value);

/** The local calendar day of an instant, as the athlete's own calendar shows it. */
export function localDay(at: number): Day {
	const date = new Date(at);
	/** At least two digits, as dates are written. */
	const pad = (n: number) => String(n).padStart(2, '0');
	return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** The window that starts at `from`: `days` days, or fewer when today comes first. */
export function windowFrom(
	from: Day,
	today: Day,
	days: number = WINDOW_DAYS
): Readonly<{ oldest: Day; newest: Day }> | null {
	if (from > today) return null;
	const end = addDays(from, days - 1);
	return { oldest: from, newest: end < today ? end : today };
}

/** An activity as Intervals.icu lists it; anything else in the reply is ignored. */
export type RemoteActivity = Readonly<{
	/** The unique name of the activity there. */
	id: string;
	/** Local start, `YYYY-MM-DDTHH:mm:ss`; used only for ordering. */
	startLocal: string;
	/** The sport, in the website's words; null when unknown. */
	type: string | null;
	/** The title; null when it has none. */
	name: string | null;
	/** The name the sender gave it; null when it has none. */
	externalId: string | null;
	/** Where the website got it from; null when unknown. */
	source: string | null;
	/** Null for a manual entry: there is no recorded file to import. */
	fileType: string | null;
}>;

/** One entry of a bulk FIT archive as the codec worker hands it over: its name and bytes. */
export type FitZipEntry = Readonly<{
	/** The entry name inside the archive, which carries the activity id. */
	name: string;
	/** The unpacked FIT bytes. */
	bytes: Uint8Array<ArrayBuffer>;
}>;

/** One activity's generated FIT file from a bulk archive, keyed by its activity id. */
export type BulkFitFile = Readonly<{
	/** The activity this file belongs to. */
	id: string;
	/** The unpacked FIT bytes. */
	bytes: Uint8Array<ArrayBuffer>;
}>;

/** Intervals.icu activity types this app imports, and the local sport each becomes. */
const SPORTS: Readonly<Record<string, SportId>> = {
	Ride: 'ride',
	VirtualRide: 'ride',
	GravelRide: 'ride',
	MountainBikeRide: 'ride',
	EBikeRide: 'ride',
	EMountainBikeRide: 'ride',
	TrackRide: 'ride',
	Velomobile: 'ride',
	Handcycle: 'ride',
	Run: 'run',
	VirtualRun: 'run',
	TrailRun: 'run',
	Swim: 'swim',
	OpenWaterSwim: 'swim',
	PoolSwim: 'swim',
	Rowing: 'row',
	VirtualRow: 'row'
};

/** Intervals.icu types that name a kind of ride or run; plain Ride and Run name none. */
const KINDS: Readonly<Record<string, ActivityKind>> = {
	VirtualRide: 'indoor',
	VirtualRun: 'indoor',
	GravelRide: 'gravel',
	MountainBikeRide: 'mtb',
	EBikeRide: 'ebike',
	EMountainBikeRide: 'ebike',
	TrailRun: 'trail',
	OpenWaterSwim: 'open-water',
	PoolSwim: 'pool',
	VirtualRow: 'indoor'
};

/** The kind an Intervals.icu activity type names, if any. */
export const remoteKind = (type: string | null): ActivityKind | undefined =>
	type ? KINDS[type] : undefined;

/** Whether to download one listed activity, or why not. */
export type ImportDecision =
	/** Import it, or leave it out with the reason. */
	Readonly<{ kind: 'download' }> | Readonly<{ kind: 'skip'; reason: string }>;

/** The local sport an Intervals.icu activity type becomes; undefined when it is not imported. */
export const remoteSport = (type: string | null): SportId | undefined =>
	type ? SPORTS[type] : undefined;

/** One activity stored on this device, as far as an import needs to recognize it. */
export type LocalActivity = Readonly<{
	/** Its unique name here, which an upload carries along. */
	id: string;
	/** When it began, in Unix milliseconds; null when unknown. */
	startedAt: number | null;
	/** Its sport. */
	sport: SportId;
	/** Whether it has a title; an import still completes one without. */
	named: boolean;
}>;

/** What is on this device already, ready to look up. */
export type Stored = Readonly<{
	/** The unique names. */
	ids: ReadonlySet<string>;
	/** The starts with their sport, of the activities that need nothing more. */
	starts: ReadonlySet<string>;
}>;
/** Prepares the activities on this device for looking up. */
export const storedActivities = (rows: readonly LocalActivity[]): Stored => ({
	ids: new Set(rows.map((row) => row.id)),
	starts: new Set(
		rows.flatMap((row) =>
			row.named && row.startedAt !== null ? [activityIdentity(row.startedAt, row.sport)] : []
		)
	)
});

/**
 * Whether a listed activity is stored here already, by its start and sport, so its file need not
 * be fetched. The listed start is local time without a zone: after travel it can miss, and then
 * the file itself settles it.
 */
export function isStoredHere(activity: RemoteActivity, stored: Stored): boolean {
	const sport = remoteSport(activity.type);
	const startedAt = new Date(activity.startLocal).getTime();
	if (!sport || !Number.isFinite(startedAt)) return false;
	return activityIdentities(startedAt, sport).some((identity) => stored.starts.has(identity));
}

/**
 * The name under which a handled activity is remembered. Activities from this app have their own
 * form: older versions remembered those as handled without ever importing them.
 */
export const handledAs = (activity: RemoteActivity): string =>
	localActivityId(activity.externalId) ? `own:${activity.id}` : activity.id;

/**
 * Whether to download one listed activity. One that this app sent is skipped only when it is on
 * this device: it may come from another phone. Strava-sourced ones carry no data through
 * Intervals.icu; manual entries have no file.
 */
export function decide(activity: RemoteActivity, stored: Stored): ImportDecision {
	const own = localActivityId(activity.externalId);
	if (own && stored.ids.has(own))
		return { kind: 'skip', reason: 'Recorded in this app and uploaded from it.' };
	if (activity.source === 'STRAVA')
		return {
			kind: 'skip',
			reason: 'Strava activities cannot be downloaded through Intervals.icu.'
		};
	if (!activity.type || !(activity.type in SPORTS))
		return {
			kind: 'skip',
			reason: `Only rides, runs, swims and rows are imported (this is ${activity.type ?? 'untyped'}).`
		};
	if (!activity.fileType)
		return { kind: 'skip', reason: 'A manual entry without a recorded file.' };
	return { kind: 'download' };
}

/** How far the import got, per athlete; resumes from `next` after a stop or failure. */
export type ImportState = Readonly<{
	/** The account the import belongs to. */
	athleteId: string;
	/** The first day the athlete asked for. */
	from: Day;
	/** The first day not yet fully imported. */
	next: Day;
	/** Activity IDs already handled (imported, duplicate or skipped), never fetched again. */
	seen: readonly string[];
	/** The activity the last run stopped at with a server error; a second time it is passed over. */
	stuck?: string;
	/**
	 * False once a run has reached today; absent or true while the import is still catching
	 * up, in which case its requests may surpass the daily budget (owner decision D7).
	 * States saved before D7 have no field and count as still catching up — the first run
	 * that reaches today writes false. Seeded true at an OAuth connect.
	 */
	initial?: boolean;
	/** The version of the import rules that listed this history; see IMPORT_RULES. */
	rules?: number;
	/** Sports whose old seen entries must be read again until today is reached. */
	retake?: readonly SportId[];
	/** Old activities already read again during that catch-up. */
	retaken?: readonly string[];
}>;

/**
 * Raise this when a change in the rules makes earlier imports incomplete: the whole history is
 * then listed once more, and only what is missing is fetched. Version 2 (2027-01-01) brings in
 * rides of the last day of each run and rides recorded with this app on another device. Version 3
 * brings in swims, which earlier rules marked as handled without fetching them. Version 4 does the same
 * for rows.
 */
export const IMPORT_RULES = 4;

/**
 * What the next run must fetch although it was handled before: the swims and rows that older rules skipped.
 * Under today's rules, whatever an unfinished run still had to do.
 */
export function retakeOf(previous: ImportState | null): Pick<ImportState, 'retake' | 'retaken'> {
	if (!previous) return {};
	const rules = previous.rules ?? 1;
	const retake = new Set(previous.retake ?? []);
	if (rules < 3) retake.add('swim');
	if (rules < 4) retake.add('row');
	return {
		...(retake.size && { retake: [...retake] }),
		...(previous.retaken?.length && { retaken: previous.retaken })
	};
}

/**
 * Where a new run starts, and the day its progress stands at meanwhile. A fresh or earlier start
 * date, or a history listed under older rules, begins at the start; an unfinished import resumes
 * at its next day. A finished one starts a week before the last day it did, however long ago that
 * was: that day was not over yet, and activities may have synced late. Its progress stays where
 * it was, so runs that are cut short do not walk back a week each time.
 */
export function resumeFrom(
	state: ImportState | null,
	from: Day,
	today: Day
): Readonly<{ start: Day; next: Day }> {
	if (!state || from < state.from) return { start: from, next: from };
	if (state.rules !== IMPORT_RULES) return { start: state.from, next: state.from };
	const tomorrow = addDays(today, 1);
	if (state.initial !== false && state.next <= today)
		return { start: state.next, next: state.next };
	const next = state.next < tomorrow ? state.next : tomorrow;
	const recheck = addDays(next, -RECHECK_DAYS);
	return { start: recheck > state.from ? recheck : state.from, next };
}

/** Whether no later run lists this day again, unless the whole history is listed. */
export const isSettled = (day: Day, today: Day): boolean => day <= addDays(today, -RECHECK_DAYS);

/**
 * Whole calendar months from one day to a later one, never negative. A month counts once
 * its day has passed, so 18 Jul to 3 Jul the next year is 11 months, not 12.
 */
export function monthsBetween(from: Day, to: Day): number {
	const [y1, m1, d1] = from.split('-').map(Number);
	const [y2, m2, d2] = to.split('-').map(Number);
	const months = (y2 - y1) * 12 + (m2 - m1);
	return Math.max(0, d2 < d1 ? months - 1 : months);
}

/** Days from one calendar day to a later one, never negative. */
export function daysBetween(from: Day, to: Day): number {
	return Math.max(
		0,
		Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000)
	);
}
