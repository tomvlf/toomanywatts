// SPDX-License-Identifier: Apache-2.0
import { formatNumber } from '$lib/shared-kernel/format';
import type { ActivityListItemDto, CalendarDay } from '../../application/queries/activity-calendar';

/**
 * A year of activities as month rows: distance, moving time, climbing and load per month,
 * which days had an activity, and a split by kind (Ride, Indoor ride...). Pure, so the
 * month list only renders. Simulations are left out as in every other total; a value an
 * activity lacks is counted as missing, never as zero.
 */

/** A sum over the activities that have the value, and how many lack it; null when none has it. */
export type Measured = Readonly<{ sum: number | null; missing: number }>;

/** Measured totals of a month or year; a total no activity measured stays null. */
export type PeriodTotals = Readonly<{
	activities: number;
	distanceM: Measured;
	movingSeconds: Measured;
	elevationGainM: Measured;
	tss: Measured;
}>;

/** The totals of one kind of activity in a month, and its share of the time. */
export type KindSummary = Readonly<{
	label: string;
	totals: PeriodTotals;
	/** Share of the month's measured moving time, 0 to 1; null when the month has none. */
	share: number | null;
}>;

/** One month on the Activities page: totals, active days and kinds. */
export type MonthSummary = Readonly<{
	/** First day of the month, `YYYY-MM-01`. */
	first: CalendarDay;
	totals: PeriodTotals;
	/** One entry per calendar day of the month: true when it holds an activity. */
	activeDays: readonly boolean[];
	activeCount: number;
	/** Kinds by moving time, then count, largest first. */
	kinds: readonly KindSummary[];
}>;

/** One year on the Activities page: totals and its months, newest first. */
export type YearSummary = Readonly<{
	year: number;
	totals: PeriodTotals;
	/** Newest month first; months after today's month are left out, so a future year has none. */
	months: readonly MonthSummary[];
}>;

type Sum = { sum: number | null; missing: number };
type Running = {
	activities: number;
	distanceM: Sum;
	movingSeconds: Sum;
	elevationGainM: Sum;
	tss: Sum;
};

const empty = (): Running => ({
	activities: 0,
	distanceM: { sum: null, missing: 0 },
	movingSeconds: { sum: null, missing: 0 },
	elevationGainM: { sum: null, missing: 0 },
	tss: { sum: null, missing: 0 }
});

function add(into: Sum, value: number | null) {
	if (value === null || !Number.isFinite(value)) into.missing++;
	else into.sum = (into.sum ?? 0) + value;
}

function count(into: Running, item: ActivityListItemDto) {
	into.activities++;
	add(into.distanceM, item.distanceM);
	add(into.movingSeconds, item.movingSeconds);
	add(into.elevationGainM, item.elevationGainM);
	add(into.tss, item.tss);
}

const daysIn = (year: number, month: number) => new Date(year, month, 0).getDate();
const pad = (n: number) => String(n).padStart(2, '0');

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
		const time = totals.movingSeconds.sum;
		summaries.push({
			first: `${year}-${pad(index + 1)}-01`,
			totals,
			activeDays: Array.from({ length }, (_, day) => days.has(day + 1)),
			activeCount: days.size,
			kinds: [...kinds]
				.map(([label, kindTotals]) => ({
					label,
					totals: kindTotals,
					share: time ? (kindTotals.movingSeconds.sum ?? 0) / time : null
				}))
				.sort(
					(a, b) =>
						(b.totals.movingSeconds.sum ?? 0) - (a.totals.movingSeconds.sum ?? 0) ||
						b.totals.activities - a.totals.activities ||
						a.label.localeCompare(b.label)
				)
		});
	}
	return { year, totals: total, months: summaries };
}

const whole = (value: number) => formatNumber(value);

/** Whole kilometres, or `--` when no activity measured distance. */
export const formatKm = (metres: number | null) => (metres === null ? '--' : whole(metres / 1000));

/** Whole metres of climbing, or `--`. */
export const formatClimb = (metres: number | null) => (metres === null ? '--' : whole(metres));

/** Days, hours and minutes ("1d 9h 37m", "22h 2m"), or `--` when no time was measured. */
export function formatSpan(seconds: number | null): string {
	if (seconds === null) return '--';
	const minutes = Math.round(seconds / 60);
	const d = Math.floor(minutes / 1440);
	const h = Math.floor((minutes % 1440) / 60);
	const m = minutes % 60;
	if (d) return `${d}d ${h}h ${m}m`;
	return h ? `${h}h ${m}m` : `${m}m`;
}
