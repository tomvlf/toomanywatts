// SPDX-License-Identifier: Apache-2.0
// The words and figures of the Time machine.
import { formatClock } from '$lib/shared-kernel/units';
import { formatDayNumber } from '$lib/shared-kernel/format';
import type { TrainingZone } from '../../application/dto';
import type {
	EffortScale,
	Figure,
	Hold,
	Place,
	SportPast
} from '../../application/queries/time-machine';
import { pull } from './road';
import { zoneName } from '../zone-names';

/** Whether the sport is measured by power or by pace. */
type Unit = SportPast['unit'];
/** What is shown for a missing value. */
const NONE = '--';

/** A day in words, with or without the year. */
export const dateText = (day: number, year = false) =>
	formatDayNumber(day, year ? 'dateLong' : 'dayLong');
/** The months under the hill, spread over it; a short history names each of its months once. */
export const monthNames = (from: number, span: number): string[] =>
	Array.from({ length: 12 }, (_, m) => {
		const day = Math.round(from + ((m + 0.5) / 12) * span);
		return dateText(day).split(' ')[1] ?? '';
	}).filter((name, m, all) => name !== all[m - 1]);
/** Who the other one is. */
export const thenText = (day: number, today: number) =>
	day === today - 365 ? 'A year ago' : dateText(day);
/** The other day in a sentence: "a year ago" or "4 Feb". */
export const thanText = (day: number, today: number) => {
	if (day === today - 365) return 'a year ago';
	const [d, month] = dateText(day).split(' ');
	return `${d} ${month === 'September' ? 'Sept' : month?.slice(0, 3)}`;
};

/** A time as text. */
export const timeText = formatClock;
/** A speed as the time for one kilometre. */
const pace = (speed: number) => formatClock(1000 / speed);

/* ---- numbers ---- */
const bestName = (seconds: number) => (seconds < 60 ? 'Sprint' : `${seconds / 60} min`);
/** The name of a number. */
function figureName(figure: Figure, unit: Unit): string {
	if (figure.kind === 'best') return bestName(figure.seconds);
	const names = {
		fitness: 'Fitness',
		hours: 'Hours a week',
		threshold: unit === 'watts' ? 'FTP' : 'Pace',
		perKg: figure.kind === 'perKg' && figure.todaysWeight ? 'W per today’s kg' : 'W per kg'
	};
	return names[figure.kind];
}
/** The value of a number as text. */
function figureText({ kind, value }: Figure, unit: Unit): string {
	if (value === null) return NONE;
	if (kind === 'hours') return value.toFixed(1);
	if (kind === 'perKg') return value.toFixed(2);
	return kind === 'fitness' || unit === 'watts' ? String(Math.round(value)) : pace(value);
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
export function rows(now: readonly Figure[], then: readonly Figure[], unit: Unit): Row[] {
	return now.map((figure, index) => {
		const other = then[index]!;
		const [a, b] = [figure.value, other.value];
		const texts = { now: figureText(figure, unit), then: figureText(other, unit) };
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
	if (up === null) return 'Estimate';
	const km = (metres / 1000).toFixed(metres < 10_000 ? 1 : 0);
	return `${km} km, ${up} m up, estimate`;
}
/** The difference in time, such as "+1:20"; empty without one. */
export const gapText = (now: number | null, then: number | null) => {
	const gap = now === null || then === null ? 0 : Math.abs(Math.round(now) - Math.round(then));
	return gap ? `+${formatClock(gap)}` : '';
};

/* ---- how long ---- */
/** The effort's word, from the seven zone names shared with the Athlete page. */
export const bandName = (index: number) => zoneName(index);
/** The range of a band, without the unit the hand shows; paces read from fast to slow. */
export function bandText({ low, high }: TrainingZone, unit: Unit): string {
	if (unit === 'watts') {
		if (low === null) return `up to ${high}`;
		return high === null ? `${low} and up` : `${low}–${high}`;
	}
	if (low === null) return `${formatClock(high!)} or slower`;
	return high === null
		? `${formatClock(low)} or faster`
		: `${formatClock(high)}–${formatClock(low)}`;
}
/** An effort with its zone and its words. */
export type Effort = Readonly<{ band: number; output: number; text: string }>;
/** The effort at a share of the scale: every band is equally tall. */
export function effortAt({ edges }: EffortScale, share: number, unit: Unit): Effort {
	const count = edges.length - 1;
	const band = Math.min(count - 1, Math.floor(share * count));
	const [low, high] = [edges[band]!, edges[band + 1]!];
	const output = low + (high - low) * (share * count - band);
	return {
		band,
		output,
		text: unit === 'watts' ? `${Math.round(output)} W` : `${pace(output)} /km`
	};
}
/** How long an effort lasts, in words. */
export function holdText(hold: Hold | null): string {
	if (!hold) return NONE;
	const { kind, seconds } = hold;
	if (kind === 'under') return `< ${durationText(seconds)}`;
	return kind === 'over' ? `${durationText(seconds)} +` : durationText(seconds);
}
/** A duration in words: seconds, minutes, then hours and tens of minutes. */
export function durationText(seconds: number): string {
	if (seconds < 59.5) return `${Math.max(1, Math.round(seconds))} s`;
	if (seconds < 585) return `${Math.round(seconds / 30) / 2} min`;
	if (seconds < 5370) return `${Math.round(seconds / 60)} min`;
	const tens = Math.round(seconds / 600);
	const [hours, minutes] = [Math.floor(tens / 6), (tens % 6) * 10];
	return minutes ? `${hours} h ${minutes}` : `${hours} h`;
}
