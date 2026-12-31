// SPDX-License-Identifier: Apache-2.0
/**
 * @file Cuts a long history into stretches of a month, and remembers how far the import got.
 */

import { addDaysToCalendarDay as addDays } from '$lib/shared-kernel/calendar-core';
import type { SportId } from '$lib/shared-kernel/sports';
import type { ActivityKind } from '$lib/shared-kernel/activity-kind';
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
	TrailRun: 'run'
};

/** Intervals.icu types that name a kind of ride or run; plain Ride and Run name none. */
const KINDS: Readonly<Record<string, ActivityKind>> = {
	VirtualRide: 'indoor',
	VirtualRun: 'indoor',
	GravelRide: 'gravel',
	MountainBikeRide: 'mtb',
	EBikeRide: 'ebike',
	EMountainBikeRide: 'ebike',
	TrailRun: 'trail'
};

/** The kind an Intervals.icu activity type names, if any. */
export const remoteKind = (type: string | null): ActivityKind | undefined =>
	type ? KINDS[type] : undefined;

/** Whether to download one listed activity, or why not. */
export type ImportDecision =
	/** Import it, or leave it out with the reason. */
	Readonly<{ kind: 'download' }> | Readonly<{ kind: 'skip'; reason: string }>;

/**
 * Whether to download one listed activity. Activities that started in this app are already
 * here; Strava-sourced ones carry no data through Intervals.icu; manual entries have no file.
 */
export function decide(activity: RemoteActivity): ImportDecision {
	if (localActivityId(activity.externalId))
		return { kind: 'skip', reason: 'Recorded in this app and uploaded from it.' };
	if (activity.source === 'STRAVA')
		return {
			kind: 'skip',
			reason: 'Strava activities cannot be downloaded through Intervals.icu.'
		};
	if (!activity.type || !(activity.type in SPORTS))
		return {
			kind: 'skip',
			reason: `Only rides and runs are imported (this is ${activity.type ?? 'untyped'}).`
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
}>;

/**
 * Where a new run starts. A fresh or earlier start date begins there; an unfinished import
 * resumes at its next day; a finished one looks back a week for activities that synced late.
 */
export function resumeFrom(state: ImportState | null, from: Day, today: Day): Day {
	if (!state || from < state.from) return from;
	if (state.next <= today) return state.next;
	const recheck = addDays(today, -(RECHECK_DAYS - 1));
	return recheck > state.from ? recheck : state.from;
}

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
