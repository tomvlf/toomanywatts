// SPDX-License-Identifier: Apache-2.0
/**
 * @file Works out where everything stands on the Activities page.
 */

import { addDays, addMonths, weekdayIndex, weekStart, type CalendarDay } from './activity-calendar';

/**
 * The arithmetic behind "Blocks and rail": which week, month or year holds a day, where every
 * block stands, how far down the list a row is, and what the rail shows. Pure and zone-free, so
 * the page only draws. Lengths in the list are CSS pixels; blocks are fractions of the stage.
 */
export type Unit = 'week' | 'month' | 'year';

/** The first and last day of something, both included. */
export type Span = Readonly<{ from: CalendarDay; to: CalendarDay }>;
/** One week, month or year. */
export type Period = Span & Readonly<{ unit: Unit }>;

/** What the periods need of an activity. Undated ones never reach them. */
export type PeriodItem = Readonly<{
	/** The unique name of the activity. */
	id: string;
	/** The sport. */
	sport: string;
	/** The day. */
	day: CalendarDay;
	/** Null when no time was measured. */
	minutes: number | null;
	/** Whether it came from the simulator. */
	simulated: boolean;
}>;

/** The week (Monday first), month or year around a day. */
export function periodAt(unit: Unit, day: CalendarDay): Period {
	if (unit === 'week') {
		const from = weekStart(day);
		return { unit, from, to: addDays(from, 6) };
	}
	if (unit === 'year')
		return { unit, from: `${day.slice(0, 4)}-01-01`, to: `${day.slice(0, 4)}-12-31` };
	const from = `${day.slice(0, 7)}-01`;
	return { unit, from, to: addDays(addMonths(from, 1), -1) };
}

/** The period before (-1) or after (1). */
export const stepPeriod = (period: Period, by: -1 | 1): Period =>
	periodAt(period.unit, by < 0 ? addDays(period.from, -1) : addDays(period.to, 1));

/** One day in milliseconds. */
const DAY_MS = 86_400_000;
/** Whole days from one day to another. */
export const daysBetween = (from: CalendarDay, to: CalendarDay) =>
	Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / DAY_MS);

/** The columns of a period: seven days, the days of a month, or twelve months. */
export function columnsOf(period: Period): Span[] {
	if (period.unit === 'year')
		return Array.from({ length: 12 }, (_, index) =>
			periodAt('month', addMonths(period.from, index))
		);
	return Array.from({ length: daysBetween(period.from, period.to) + 1 }, (_, index) => {
		const day = addDays(period.from, index);
		return { from: day, to: day };
	});
}

/**
 * The columns one button covers. In a month a finger needs more than a day's width, so a button
 * covers a week; a single day at either end joins the week beside it.
 */
export function buttonSpans(period: Period): { start: number; count: number }[] {
	const columns = columnsOf(period);
	if (period.unit !== 'month') return columns.map((_, start) => ({ start, count: 1 }));
	const spans: { start: number; count: number }[] = [];
	columns.forEach((column, index) => {
		const last = spans.at(-1);
		const monday = weekdayIndex(column.from) === 0;
		if (!last || (monday && last.count > 1 && index < columns.length - 1))
			spans.push({ start: index, count: 1 });
		else last.count++;
	});
	return spans;
}

/** The least minutes a full-height column stands for, so one short ride never fills the stage. */
export const FULL_COLUMN: Readonly<Record<Unit, number>> = { week: 150, month: 200, year: 600 };
/** Part of a column left empty on each side. */
const GAP: Readonly<Record<Unit, number>> = { week: 0.06, month: 0.12, year: 0.1 };
/** The highest column ends just below the top of the stage. */
const HEADROOM = 0.97;

/** One activity on the stage: fractions of its width and height, measured from the bottom left. */
export type Block = Readonly<{
	/** The unique name of the activity. */
	id: string;
	/** The sport; it decides the color. */
	sport: string;
	/** The distance from the left. */
	left: number;
	/** The width. */
	width: number;
	/** The distance from the bottom. */
	bottom: number;
	/** The height: longer activities are higher. */
	height: number;
	/** No time measured: drawn as a flat outline, so it is seen but claims no length. */
	unmeasured: boolean;
}>;

/** Where every activity of a period stands, the day's first at the bottom. Simulations get none. */
export function layoutBlocks(items: readonly PeriodItem[], period: Period): Block[] {
	const columns = columnsOf(period);
	const width = 1 / columns.length;
	const side = width * GAP[period.unit];
	/** Which column a day belongs to: the month in a year, else the day in the period. */
	const index = (day: CalendarDay) =>
		period.unit === 'year' ? Number(day.slice(5, 7)) - 1 : daysBetween(period.from, day);
	const sums = columns.map(() => 0);
	const inside = items
		.filter((item) => !item.simulated && item.day >= period.from && item.day <= period.to)
		.reverse();
	for (const item of inside) sums[index(item.day)] += item.minutes ?? 0;
	const most = Math.max(FULL_COLUMN[period.unit], ...sums);
	const tops = columns.map(() => 0);
	return inside.map((item) => {
		const column = index(item.day);
		const height = ((item.minutes ?? 0) / most) * HEADROOM;
		const bottom = tops[column];
		tops[column] += height;
		return {
			id: item.id,
			sport: item.sport,
			left: column * width + side,
			width: width - 2 * side,
			bottom,
			height,
			unmeasured: item.minutes === null
		};
	});
}

/** Row and heading heights of the list, in CSS pixels. */
export type Sizes = Readonly<{ heading: number; row: number }>;
/** One month of the list, newest first; `first` is the index of its first item. */
export type MonthBox = Readonly<{
	/** The first day of the month. */
	month: CalendarDay;
	/** Where the month begins in the list. */
	top: number;
	/** How much room it takes. */
	height: number;
	first: number;
	/** How many activities it has. */
	count: number;
}>;

/** The list's months with activities and their places. `items` are dated and newest first. */
export function monthBoxes(items: readonly PeriodItem[], sizes: Sizes): MonthBox[] {
	const boxes: MonthBox[] = [];
	let top = 0;
	for (let first = 0; first < items.length;) {
		const key = items[first].day.slice(0, 7);
		let end = first + 1;
		while (end < items.length && items[end].day.startsWith(key)) end++;
		const height = sizes.heading + (end - first) * sizes.row;
		boxes.push({ month: `${key}-01`, top, height, first, count: end - first });
		top += height;
		first = end;
	}
	return boxes;
}

/** The first index whose test holds; the length when none does. Tests go false, then true. */
function firstWhere(length: number, test: (index: number) => boolean) {
	let [low, high] = [0, length];
	while (low < high) {
		const middle = (low + high) >> 1;
		if (test(middle)) high = middle;
		else low = middle + 1;
	}
	return low;
}

/** Where the items of a period are in a list that has the newest first: `slice(start, end)`. */
export function rangeOf(items: readonly PeriodItem[], span: Span): [start: number, end: number] {
	return [
		firstWhere(items.length, (index) => items[index].day <= span.to),
		firstWhere(items.length, (index) => items[index].day < span.from)
	];
}

/** The item whose row holds a place in the list; a heading belongs to the row below it. */
export function itemAt(boxes: readonly MonthBox[], sizes: Sizes, y: number): number {
	if (!boxes.length) return -1;
	const at = Math.min(
		boxes.length - 1,
		firstWhere(boxes.length, (index) => boxes[index].top + boxes[index].height > y)
	);
	const box = boxes[at];
	const row = Math.floor((y - box.top - sizes.heading) / sizes.row);
	return box.first + Math.max(0, Math.min(box.count - 1, row));
}

/**
 * Where to scroll so the newest activity on or before a day is on top. The first row of a month
 * brings its heading along. With nothing that old, the oldest activity.
 */
export function offsetOf(
	boxes: readonly MonthBox[],
	sizes: Sizes,
	items: readonly PeriodItem[],
	day: CalendarDay
): number {
	if (!items.length) return 0;
	const index = Math.min(
		items.length - 1,
		firstWhere(items.length, (at) => items[at].day <= day)
	);
	const box = boxes[firstWhere(boxes.length, (at) => boxes[at].first + boxes[at].count > index)];
	return index === box.first ? box.top : box.top + sizes.heading + (index - box.first) * sizes.row;
}

/** Months on the rail, newest first: every month of the years with an activity, up to `newest`. */
export function railMonths(items: readonly PeriodItem[], newest: CalendarDay): CalendarDay[] {
	const years = new Set(items.map((item) => item.day.slice(0, 4))).add(newest.slice(0, 4));
	const last = `${newest.slice(0, 7)}-01`;
	const first = `${(items.at(-1)?.day ?? newest).slice(0, 7)}-01`;
	return [...years]
		.sort()
		.reverse()
		.flatMap((year) =>
			Array.from({ length: 12 }, (_, index) => `${year}-${String(12 - index).padStart(2, '0')}-01`)
		)
		.filter((month) => month <= last && month >= first);
}

/** One mark on the rail: a year, or a tick as long as the time of the months it stands for. */
export type RailMark = Readonly<{
	/** Middle of the mark, as a fraction of the rail's height. */
	at: number;
	/** The months it stands for: index and count in `railMonths`. */
	start: number;
	/** How many months it stands for. */
	count: number;
	/** The year to write; null for a tick. */
	year: string | null;
	/** 0 to 1, against the busiest mark; 0 for a year. */
	length: number;
}>;

/** Room for the name of a year, in pixels. */
const YEAR_PX = 18;
/** Room for a tick, in pixels. */
const TICK_PX = 5;

/**
 * Fit the rail to its height. A tick stands for 1, 3 or 6 months, so ticks stay apart. Years are
 * named every 1, 2, 5, 10 or 20 years. Ticks a year label would cover are left out.
 */
export function railMarks(
	months: readonly CalendarDay[],
	minutes: ReadonlyMap<CalendarDay, number>,
	height: number
): RailMark[] {
	if (!months.length || height <= 0) return [];
	const pitch = height / months.length;
	const group = [1, 3, 6].find((size) => size * pitch >= TICK_PX) ?? 12;
	const every = [1, 2, 5, 10, 20].find((years) => years * 12 * pitch >= YEAR_PX) ?? 50;
	const marks: RailMark[] = [];
	const labels: number[] = [];
	const newest = Number(months[0].slice(0, 4));
	months.forEach((month, start) => {
		const year = month.slice(0, 4);
		if (start && months[start - 1].startsWith(year)) return;
		const at = (start + 0.5) / months.length;
		const far = !labels.length || (at - labels.at(-1)!) * height >= YEAR_PX;
		if (!far || (newest - Number(year)) % every) return;
		labels.push(at);
		marks.push({ at, start, count: 1, year, length: 0 });
	});
	if (group === 12) return marks;
	const ticks: { at: number; start: number; count: number; sum: number }[] = [];
	for (let start = 0; start < months.length; start += group) {
		const part = months.slice(start, start + group);
		ticks.push({
			at: (start + part.length / 2) / months.length,
			start,
			count: part.length,
			sum: part.reduce((sum, month) => sum + (minutes.get(month) ?? 0), 0)
		});
	}
	const most = Math.max(1, ...ticks.map((tick) => tick.sum));
	for (const { sum, ...tick } of ticks)
		if (labels.every((at) => Math.abs(at - tick.at) * height >= YEAR_PX / 2))
			marks.push({ ...tick, year: null, length: sum / most });
	return marks.sort((a, b) => a.at - b.at);
}

/** The month under a pointer on the rail; places outside it give the nearest end. */
export const railIndex = (y: number, height: number, count: number) =>
	Math.max(0, Math.min(count - 1, Math.floor((y / height) * count)));

/**
 * The day the page goes to for a month on the rail. While weeks are shown that is the month's last
 * whole week, so the week above and the month in the list agree.
 */
export function railDay(month: CalendarDay, unit: Unit, today: CalendarDay): CalendarDay {
	const { from, to } = periodAt('month', month);
	if (today >= from && today <= to) return today;
	if (unit !== 'week' || weekdayIndex(to) === 6) return to;
	return addDays(weekStart(to), -1);
}

/** The part of a period on screen, as fractions of its width; null when none of it is. */
export function hereSpan(
	period: Span,
	oldest: CalendarDay,
	newest: CalendarDay
): { left: number; width: number } | null {
	if (newest < period.from || oldest > period.to) return null;
	const days = daysBetween(period.from, period.to) + 1;
	const start = Math.max(0, daysBetween(period.from, oldest));
	const end = Math.min(days, daysBetween(period.from, newest) + 1);
	return { left: start / days, width: (end - start) / days };
}

/** Kept by the page: what is shown, and whether scrolling may change the day. */
export type View = Readonly<{ unit: Unit; day: CalendarDay; hold: boolean }>;

/** One level closer: a year opens a month, a month a week. A week has no closer level: null. */
export function zoomIn(view: View, column: Span, today: CalendarDay): View | null {
	if (view.unit === 'week') return null;
	const to =
		view.unit === 'year' ? periodAt('month', column.from).to : periodAt('week', column.from).to;
	return {
		unit: view.unit === 'year' ? 'month' : 'week',
		day: to > today && column.from <= today ? today : to,
		hold: true
	};
}
