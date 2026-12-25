// SPDX-License-Identifier: Apache-2.0
// The words and figures of the Time machine.
import type { TrainingZone } from '../../application/dto';
import type {
	EffortScale,
	Figure,
	Hold,
	Place,
	SportPast
} from '../../application/queries/time-machine';
import { pull } from './road';

type Unit = SportPast['unit'];
const DAY_MS = 86_400_000;
const NONE = '--';

export const dateText = (day: number, year = false) =>
	new Date(day * DAY_MS).toLocaleDateString('en-GB', {
		day: 'numeric',
		month: 'long',
		...(year ? { year: 'numeric' } : {}),
		timeZone: 'UTC'
	});
/** Who the other one is. */
export const thenText = (day: number, today: number) =>
	day === today - 365 ? 'A year ago' : dateText(day);

export function clock(seconds: number): string {
	const all = Math.round(seconds);
	const two = (value: number) => String(value).padStart(2, '0');
	const [h, m, s] = [Math.floor(all / 3600), Math.floor((all % 3600) / 60), all % 60];
	return h ? `${h}:${two(m)}:${two(s)}` : `${m}:${two(s)}`;
}
export const timeText = (seconds: number | null) => (seconds === null ? NONE : clock(seconds));
const pace = (speed: number) => clock(1000 / speed);

/* ---- numbers ---- */
const bestName = (seconds: number) => (seconds < 60 ? 'Sprint' : `${seconds / 60} min`);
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
function figureText({ kind, value }: Figure, unit: Unit): string {
	if (value === null) return NONE;
	if (kind === 'hours') return value.toFixed(1);
	if (kind === 'perKg') return value.toFixed(2);
	return kind === 'fitness' || unit === 'watts' ? String(Math.round(value)) : pace(value);
}
export type Row = Readonly<{
	name: string;
	now: string;
	then: string;
	won: 'now' | 'then' | null;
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
export const gapText = (now: number | null, then: number | null) => {
	const gap = now === null || then === null ? 0 : Math.abs(Math.round(now) - Math.round(then));
	return gap ? `+${clock(gap)}` : '';
};
/** The winner in words, for who does not see the picture. */
export function raceText(now: number | null, then: number | null, other: string): string {
	const gap = gapText(now, then).slice(1);
	if (now === null || then === null) return '';
	if (!gap) return 'Equally fast';
	return now < then ? `Today is ${gap} faster` : `${other} is ${gap} faster`;
}

/* ---- how long ---- */
const BANDS = ['Very easy', 'Easy', 'Steady', 'Hard', 'Very hard', 'All out', 'Sprint'];
export const bandName = (index: number) => BANDS[index]!;
/** The range of a band, without the unit the hand shows; paces read from fast to slow. */
export function bandText({ low, high }: TrainingZone, unit: Unit): string {
	if (unit === 'watts') {
		if (low === null) return `up to ${high}`;
		return high === null ? `${low} and up` : `${low}–${high}`;
	}
	if (low === null) return `${clock(high!)} or slower`;
	return high === null ? `${clock(low)} or faster` : `${clock(high)}–${clock(low)}`;
}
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
export function holdText(hold: Hold | null): string {
	if (!hold) return NONE;
	const { kind, seconds } = hold;
	if (kind === 'under') return `< ${span(seconds)}`;
	return kind === 'over' ? `${span(seconds)} +` : span(seconds);
}
function span(seconds: number): string {
	if (seconds < 59.5) return `${Math.max(1, Math.round(seconds))} s`;
	if (seconds < 585) return `${Math.round(seconds / 30) / 2} min`;
	if (seconds < 5370) return `${Math.round(seconds / 60)} min`;
	const tens = Math.round(seconds / 600);
	const [hours, minutes] = [Math.floor(tens / 6), (tens % 6) * 10];
	return minutes ? `${hours} h ${minutes}` : `${hours} h`;
}
