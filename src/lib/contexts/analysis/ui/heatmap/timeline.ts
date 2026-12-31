// SPDX-License-Identifier: Apache-2.0
import { formatDate, formatNumber } from '$lib/shared-kernel/format';
import type { HeatmapOverview } from '../../application/dto';
import { messages } from '../messages';

/** The timeline under the heatmap: months, bars, words and speeds, without any DOM. */

/** A month is counted as year * 12 + month (0 to 11), as in the overview. */
export type Timeline = Readonly<{
	/** The first month on the timeline. */
	first: number;
	/** Kilometres never ridden before, per month. */
	gain: readonly number[];
	/** Kilometres of road up to and including each month. */
	total: readonly number[];
}>;

/** The number of a month, counted from the year 0. */
export const monthOf = (date: Date): number => date.getFullYear() * 12 + date.getMonth();

/**
 * From the first activity, or January of this year when that is earlier, up to this month: a
 * new rider sees a year fill up instead of one giant bar. Null when no activity has a date.
 */
export function timelineOf(
	overview: Pick<HeatmapOverview, 'firstMonth' | 'months' | 'gainKm' | 'undated'>,
	now: number
): Timeline | null {
	if (overview.firstMonth === null) return null;
	const first = Math.min(overview.firstMonth, now - (now % 12));
	const last = Math.max(overview.firstMonth + overview.months - 1, now);
	const gain = Array.from(
		{ length: last - first + 1 },
		(_, i) => overview.gainKm[first + i - overview.firstMonth!] ?? 0
	);
	let sum = 0;
	const total = gain.map((km) => (sum += km));
	// Activities without a date are drawn at the end only, so only there do they count.
	total[total.length - 1] += overview.undated.km;
	return { first, gain, total };
}

/**
 * What the map draws at one point of the timeline, in months of the overview: what was new in
 * the first `known` is new no more, and the first `shown` are drawn. The end of the timeline
 * counts one month more, which adds the activities without a date.
 */
export function monthsAt(
	overview: Pick<HeatmapOverview, 'firstMonth' | 'months'>,
	timeline: Timeline | null,
	index: number
): Readonly<{ known: number; shown: number }> {
	const { firstMonth, months } = overview;
	if (!timeline || firstMonth === null) return { known: months, shown: months + 1 };
	const month = timeline.first + index - firstMonth;
	/** Keeps a month within the time shown. */
	const within = (at: number) => Math.min(months, Math.max(0, at));
	const isLast = index >= timeline.gain.length - 1;
	return { known: within(month), shown: isLast ? months + 1 : within(month + 1) };
}

/** A bar: `months` months from `at` on, and how high it stands next to the highest, 0 to 1. */
export type Bar = Readonly<{ at: number; months: number; height: number }>;
/** Past this many months a bar is a quarter of a year, so it stays wide enough to see. */
const MONTH_BARS = 60;

/** The bars, each as high as its new kilometres. */
export function barsOf(timeline: Timeline): Bar[] {
	const group = timeline.gain.length > MONTH_BARS ? 3 : 1;
	/** The bars while they are being made. */
	const bars: { at: number; months: number; km: number }[] = [];
	timeline.gain.forEach((km, i) => {
		const bar = bars.at(-1);
		if (bar && (timeline.first + i) % group) {
			bar.months++;
			bar.km += km;
		} else bars.push({ at: i, months: 1, km });
	});
	const top = Math.max(...bars.map((bar) => bar.km)) || 1;
	return bars.map(({ at, months, km }) => ({ at, months, height: km / top }));
}

/** Room one year number needs, in pixels. */
const YEAR_WIDTH = 40;

/** Year numbers under the bars, each at its January; the newest wins where room is short. */
export function yearsOf(timeline: Timeline, width: number): { year: number; left: number }[] {
	const months = timeline.gain.length;
	const years: { year: number; left: number }[] = [];
	let free = width;
	for (let year = Math.floor((timeline.first + months - 1) / 12); ; year--) {
		const at = Math.max(0, year * 12 - timeline.first);
		const left = Math.max(0, Math.min((at / months) * width, width - YEAR_WIDTH));
		if (left + YEAR_WIDTH <= free + 0.5) {
			years.unshift({ year, left });
			free = left;
		}
		if (year * 12 <= timeline.first) return years;
	}
}

/** Milliseconds per month while playing: calm for a few months, never over 10 s in all. */
export const playDelay = (months: number): number =>
	Math.max(80, Math.min(260, 10_000 / Math.max(1, months)));

/** A month in words, such as "Dec 2026". */
export const monthName = (month: number): string =>
	formatDate(new Date(Math.floor(month / 12), month % 12, 1).getTime(), 'monthYear');

/** Whole kilometres, with one decimal under ten. */
export const kilometres = (km: number): string => formatNumber(km, km < 9.95 ? 1 : 0);

/** GPS wanders a little on known roads: less than this is not called new. */
const NEW_KM = 0.5;

/** The words for one month, on the map and for a screen reader. */
export function wordsAt(timeline: Timeline, index: number) {
	const m = messages();
	const name = monthName(timeline.first + index);
	const roads = m.km_of_roads(kilometres(timeline.total[index]));
	const gained = timeline.gain[index];
	const isNew = gained >= NEW_KM;
	const news = isNew ? m.km_new(kilometres(gained)) : m.nothing_new;
	return { name, roads, isNew, news, spoken: `${name}, ${roads}, ${news}` };
}
