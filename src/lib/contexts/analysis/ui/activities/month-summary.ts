// SPDX-License-Identifier: Apache-2.0
import { formatNumber } from '$lib/shared-kernel/format';
import { formatTime } from './labels';
import {
	type ActivityListItemDto,
	type CalendarDay,
	type Period
} from '../../application/queries/activity-calendar';

/**
 * Totals of any period (week, month, year): distance, time, climbing and load, which days
 * had an activity, and a split by kind (Ride, Indoor ride...). Pure, so the page only
 * renders. Simulations are left out as in every other total; a value an activity lacks is
 * counted as missing, never as zero. Time follows D2: moving time, else whole duration.
 * Distance and climbing are only missing for a ride or run that is not indoor, because an
 * indoor workout has none to miss.
 */

/** A sum over the activities that have the value, and how many lack it; null when none has it. */
export type Measured = Readonly<{ sum: number | null; missing: number }>;

/** Measured totals of a period; a total no activity measured stays null. */
export type PeriodTotals = Readonly<{
	/** How many activities there were. */
	activities: number;
	/** Distance, in metres. */
	distanceM: Measured;
	/** Time in seconds, from D2: moving time, else whole duration. */
	movingSeconds: Measured;
	/** Metres climbed. */
	elevationGainM: Measured;
	/** Training load. */
	tss: Measured;
}>;

/** The totals of one kind of activity in a period, and its share of the time. */
export type KindSummary = Readonly<{
	/** The name of the kind. */
	label: string;
	/** Its totals. */
	totals: PeriodTotals;
	/** Share of the period's measured time, 0 to 1; null when the period has none. */
	share: number | null;
}>;

/** The summary of any period: totals, active days and kinds. */
export type PeriodSummary = Readonly<{
	/** The totals. */
	totals: PeriodTotals;
	/** Days in the period that hold a counted activity. */
	activeDays: ReadonlySet<CalendarDay>;
	/** Kinds by time, then count, largest first. */
	kinds: readonly KindSummary[];
}>;

/** One month on the Activities page: totals, active days and kinds. */
export type MonthSummary = Readonly<{
	/** First day of the month, `YYYY-MM-01`. */
	first: CalendarDay;
	/** The totals of the month. */
	totals: PeriodTotals;
	/** One entry per calendar day of the month: true when it holds an activity. */
	activeDays: readonly boolean[];
	/** How many days had an activity. */
	activeCount: number;
	/** Kinds by time, then count, largest first. */
	kinds: readonly KindSummary[];
}>;

/** One year on the Activities page: totals and its months, newest first. */
export type YearSummary = Readonly<{
	/** The year. */
	year: number;
	/** The totals of the year. */
	totals: PeriodTotals;
	/** Newest month first; months after today's month are left out, so a future year has none. */
	months: readonly MonthSummary[];
}>;

/** A sum that is still growing. */
type Sum = { sum: number | null; missing: number };
/** The totals while they are being added up. */
type Running = {
	/** How many activities there were. */
	activities: number;
	/** Distance, in metres. */
	distanceM: Sum;
	/** Seconds in motion. */
	movingSeconds: Sum;
	/** Metres climbed. */
	elevationGainM: Sum;
	/** Training load. */
	tss: Sum;
};

/** Totals with nothing in them yet. */
const empty = (): Running => ({
	activities: 0,
	distanceM: { sum: null, missing: 0 },
	movingSeconds: { sum: null, missing: 0 },
	elevationGainM: { sum: null, missing: 0 },
	tss: { sum: null, missing: 0 }
});

/** Adds a value, or notes that it is missing. */
function add(into: Sum, value: number | null) {
	if (value === null || !Number.isFinite(value)) into.missing++;
	else into.sum = (into.sum ?? 0) + value;
}

/**
 * Add a value that is only expected of some activities. Present values always sum; the
 * missing count only grows when the activity was expected to have the value.
 */
function addExpected(into: Sum, value: number | null, expected: boolean) {
	if (value === null || !Number.isFinite(value)) {
		if (expected) into.missing++;
	} else {
		into.sum = (into.sum ?? 0) + value;
	}
}

/** Time in seconds; null when it was not measured. */
const timeSeconds = (item: ActivityListItemDto): number | null => {
	const minutes = item.durationMinutes;
	return minutes === null ? null : minutes * 60;
};

/**
 * Whether distance and climbing are expected of an activity. An indoor ride or run has
 * none to miss; every other ride or run is outdoor and should have them. Other sports are
 * not expected to have distance or climbing either, and water is level.
 */
const expectsDistance = (item: ActivityListItemDto): boolean =>
	(item.sport === 'ride' || item.sport === 'run') && item.kind !== 'indoor';

/** Adds one activity to the totals. */
function count(into: Running, item: ActivityListItemDto) {
	into.activities++;
	const expected = expectsDistance(item);
	addExpected(into.distanceM, item.distanceM, expected);
	addExpected(into.elevationGainM, item.elevationGainM, expected);
	add(into.movingSeconds, timeSeconds(item));
	add(into.tss, item.tss);
}

/** Sort kinds by measured time, then activity count, then label. */
const byTimeThenCount = (a: KindSummary, b: KindSummary) =>
	(b.totals.movingSeconds.sum ?? 0) - (a.totals.movingSeconds.sum ?? 0) ||
	b.totals.activities - a.totals.activities ||
	a.label.localeCompare(b.label);

/** The kinds with their share of the time. */
const toKindSummaries = (kinds: ReadonlyMap<string, Running>, time: number | null): KindSummary[] =>
	[...kinds]
		.map(([label, kindTotals]) => ({
			label,
			totals: kindTotals,
			share: time ? (kindTotals.movingSeconds.sum ?? 0) / time : null
		}))
		.sort(byTimeThenCount);

/** How many days a month has. */
const daysIn = (year: number, month: number) => new Date(year, month, 0).getDate();
/** A number with two digits. */
const pad = (n: number) => String(n).padStart(2, '0');

/**
 * Summarize any period (week, month, year). Simulations and undated activities are left
 * out. `dayOf` turns a timestamp into the athlete's local calendar day.
 */
export function periodSummary(
	items: readonly ActivityListItemDto[],
	period: Period,
	dayOf: (time: number) => CalendarDay
): PeriodSummary {
	const total = empty();
	const days = new Set<CalendarDay>();
	const kinds = new Map<string, Running>();
	for (const item of items) {
		if (item.simulated || item.recordedAt === null) continue;
		const day = dayOf(item.recordedAt);
		if (day < period.from || day > period.to) continue;
		count(total, item);
		days.add(day);
		const kind = kinds.get(item.kindLabel) ?? empty();
		count(kind, item);
		kinds.set(item.kindLabel, kind);
	}
	return {
		totals: total,
		activeDays: days,
		kinds: toKindSummaries(kinds, total.movingSeconds.sum)
	};
}

/** Summarize one calendar year; `today` caps the current year at its month. */
export function yearSummary(
	items: readonly ActivityListItemDto[],
	year: number,
	today: CalendarDay,
	dayOf: (time: number) => CalendarDay
): YearSummary {
	const prefix = `${year}-`;
	const thisYear = Number(today.slice(0, 4));
	const lastMonth = year > thisYear ? 0 : year === thisYear ? Number(today.slice(5, 7)) : 12;
	const total = empty();
	const months = Array.from({ length: 12 }, () => ({
		totals: empty(),
		days: new Set<number>(),
		kinds: new Map<string, Running>()
	}));
	for (const item of items) {
		if (item.simulated || item.recordedAt === null) continue;
		const day = dayOf(item.recordedAt);
		if (!day.startsWith(prefix)) continue;
		const month = months[Number(day.slice(5, 7)) - 1];
		count(total, item);
		count(month.totals, item);
		month.days.add(Number(day.slice(8, 10)));
		const kind = month.kinds.get(item.kindLabel) ?? empty();
		count(kind, item);
		month.kinds.set(item.kindLabel, kind);
	}
	const summaries: MonthSummary[] = [];
	for (let index = lastMonth - 1; index >= 0; index--) {
		const { totals, days, kinds } = months[index];
		const length = daysIn(year, index + 1);
		summaries.push({
			first: `${year}-${pad(index + 1)}-01`,
			totals,
			activeDays: Array.from({ length }, (_, day) => days.has(day + 1)),
			activeCount: days.size,
			kinds: toKindSummaries(kinds, totals.movingSeconds.sum)
		});
	}
	return { year, totals: total, months: summaries };
}

/** A whole number in the app's way of writing. */
const whole = (value: number) => formatNumber(value);

/** Whole kilometres, or `--` when no activity measured distance. */
export const formatKm = (metres: number | null) => (metres === null ? '--' : whole(metres / 1000));

/** Whole metres of climbing, or `--`. */
export const formatClimb = (metres: number | null) => (metres === null ? '--' : whole(metres));

/** A time in seconds as the page writes it, or `--` when no time was measured. */
export const formatSpan = (seconds: number | null) =>
	formatTime(seconds === null ? null : seconds / 60);
