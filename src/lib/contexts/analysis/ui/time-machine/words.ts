// SPDX-License-Identifier: Apache-2.0
// The words and figures of the Time machine.
import { formatClock } from '$lib/shared-kernel/units';
import { formatDayNumber, formatNumber } from '$lib/shared-kernel/format';
import type { Figure, Place, SportPast } from '../../application/queries/time-machine';
import { pull } from './road';
import { messages } from '../messages';

/** Whether the sport is measured by power or by pace. */
type Unit = SportPast['unit'];
/** What is shown for a missing value. */
const NONE = '--';

/** A day in words, with or without the year. */
export const dateText = (day: number, year = false) =>
	formatDayNumber(day, year ? 'dateLong' : 'dayLong');
/** The months under the hill, spread over it; a short history names each of its months once. */
export const monthNames = (from: number, span: number): { name: string; short: string }[] =>
	Array.from({ length: 12 }, (_, m) => {
		const day = Math.round(from + ((m + 0.5) / 12) * span);
		return { name: formatDayNumber(day, 'month'), short: formatDayNumber(day, 'monthShort') };
	}).filter(({ name }, m, all) => name !== all[m - 1]?.name);
/** Who the other one is. */
export const thenText = (day: number, today: number) =>
	day === today - 365 ? messages().a_year_ago : dateText(day);
/** The other day in a sentence: "a year ago" or "4 Feb". */
export const thanText = (day: number, today: number) => {
	if (day === today - 365) return messages().a_year_ago_lower;
	return formatDayNumber(day, 'day');
};

/** A time as text. */
export const timeText = formatClock;
/** A speed as the time over the sport's own pace distance. */
const pace = (speed: number, metres: number) => formatClock(metres / speed);
/** The unit after a pace, without the leading slash. */
export const paceUnit = (metres: number) => (metres === 1000 ? 'km' : `${metres} m`);

/* ---- numbers ---- */
const bestName = (seconds: number) => {
	const m = messages();
	return seconds < 60 ? m.sprint : m.min_n(seconds / 60);
};
/** A distance in metres, and from 5 km on in kilometres. */
const distanceName = (metres: number) =>
	metres < 5000 ? `${formatNumber(metres)} m` : `${formatNumber(metres / 1000)} km`;
/** The name of a number. */
function figureName(figure: Figure, unit: Unit): string {
	const m = messages();
	if (figure.kind === 'best') return bestName(figure.seconds);
	if (figure.kind === 'distance') return distanceName(figure.metres);
	const names = {
		fitness: m.fitness,
		hours: m.hours_a_week,
		kilometres: m.kilometres_a_week,
		threshold: unit === 'watts' ? m.ftp : m.stat_pace,
		perKg: figure.kind === 'perKg' && figure.todaysWeight ? m.w_per_todays_kg : m.w_per_kg
	};
	return names[figure.kind];
}
/** The value of a number as text. */
function figureText(figure: Figure, unit: Unit, paceMetres: number): string {
	const { kind, value } = figure;
	if (value === null) return NONE;
	// A rower knows the time over a distance, a swimmer the pace per 100 m.
	if (kind === 'distance' && unit === 'watts') return formatClock(figure.metres / value);
	if (kind === 'hours' || kind === 'kilometres') return formatNumber(value, 1, true);
	if (kind === 'perKg') return formatNumber(value, 2, true);
	return kind === 'fitness' || unit === 'watts'
		? String(Math.round(value))
		: pace(value, paceMetres);
}
/** One number on both days. */
export type Row = Readonly<{
	/** The name of the number. */
	name: string;
	/** Its value today. */
	now: string;
	/** Its value on the other day. */
	then: string;
	/** Which day is better; null when neither is. */
	won: 'now' | 'then' | null;
	/** Both days have a value, so the row can be compared at all. */
	both: boolean;
	/** How far the edge is pulled to the right, in % of the width. */
	by: number;
}>;
/** Both days side by side. A row is won only when both values are there and read differently. */
export function rows(
	now: readonly Figure[],
	then: readonly Figure[],
	unit: Unit,
	paceMetres = 1000
): Row[] {
	return now.map((figure, index) => {
		const other = then[index]!;
		const [a, b] = [figure.value, other.value];
		const texts = {
			now: figureText(figure, unit, paceMetres),
			then: figureText(other, unit, paceMetres)
		};
		const level = a === null || b === null || texts.now === texts.then;
		return {
			// The other day tells whether it had a weight of its own.
			name: figureName(other, unit),
			...texts,
			won: level ? null : a > b ? 'now' : 'then',
			both: a !== null && b !== null,
			by: pull(a, b)
		};
	});
}

/* ---- climbs and races ---- */
/** What stands under the name of a place. */
export function placeText({ metres, up }: Place): string {
	const m = messages();
	if (up === null) return m.estimate;
	const km = formatNumber(metres / 1000, metres < 10_000 ? 1 : 0, true);
	return m.place_estimate(km, String(up));
}

/* ---- power and pace ---- */
/** An output as text: "262 W", "4:50 /km" or "2:05 /100 m". */
export function outputText(output: number | null, unit: Unit, paceMetres = 1000): string {
	if (output === null) return NONE;
	return unit === 'watts'
		? `${Math.round(output)} W`
		: `${pace(output, paceMetres)} /${paceUnit(paceMetres)}`;
}
