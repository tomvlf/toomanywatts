// SPDX-License-Identifier: Apache-2.0
import type { SportId } from '$lib/shared-kernel/sports';
import type { ActivityKind } from '$lib/shared-kernel/activity-kind';
import { localActivityId } from './model';

/** A calendar day as Intervals.icu takes it: `YYYY-MM-DD` in the athlete's local time. */
export type Day = string;

/** One import request covers at most this many days, so a long history arrives in steps. */
export const WINDOW_DAYS = 31;
/** A finished import looks this far back again next time, for activities that synced late. */
export const RECHECK_DAYS = 7;

const DAY_MS = 86_400_000;
const DAY = /^\d{4}-\d{2}-\d{2}$/;

/** Whether a string is a real calendar day as `YYYY-MM-DD`. */
export const isDay = (value: string): value is Day =>
	DAY.test(value) && new Date(`${value}T00:00:00Z`).toISOString().startsWith(value);

/** The local calendar day of an instant, as the athlete's own calendar shows it. */
export function localDay(at: number): Day {
	const date = new Date(at);
	const pad = (n: number) => String(n).padStart(2, '0');
	return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** Calendar arithmetic on days, independent of time zones and daylight saving. */
export function addDays(day: Day, days: number): Day {
	return new Date(Date.parse(`${day}T00:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10);
}

/** The window that starts at `from`: 31 days, or fewer when today comes first. */
export function windowFrom(from: Day, today: Day): Readonly<{ oldest: Day; newest: Day }> | null {
	if (from > today) return null;
	const end = addDays(from, WINDOW_DAYS - 1);
	return { oldest: from, newest: end < today ? end : today };
}

/** An activity as Intervals.icu lists it; anything else in the reply is ignored. */
export type RemoteActivity = Readonly<{
	id: string;
	/** Local start, `YYYY-MM-DDTHH:mm:ss`; used only for ordering. */
	startLocal: string;
	type: string | null;
	name: string | null;
	externalId: string | null;
	source: string | null;
	/** Null for a manual entry: there is no recorded file to import. */
	fileType: string | null;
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
	athleteId: string;
	/** The first day the athlete asked for. */
	from: Day;
	/** The first day not yet fully imported. */
	next: Day;
	/** Activity IDs already handled (imported, duplicate or skipped), never fetched again. */
	seen: readonly string[];
	/** The activity the last run stopped at with a server error; a second time it is passed over. */
	stuck?: string;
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
