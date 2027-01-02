// SPDX-License-Identifier: Apache-2.0
/**
 * @file Everything the Time machine page shows: the athlete today beside the athlete on another day of
 * the last year, in fitness, best efforts and estimated times.
 */

import { getLocale, type Locale } from '$lib/shared-kernel/locale';
import { speedFromPower } from '$lib/shared-kernel/road-model';
import { rowingSpeed } from '$lib/shared-kernel/rowing';
import {
	sportId,
	SPORTS,
	type SportDescriptor,
	type SportId,
	type SportRegistry
} from '$lib/shared-kernel/sports';
import { err, ok, type ClockPort, type Result } from '$lib/shared-kernel/types';
import {
	BEST_WINDOW_DAYS,
	bestsOn,
	CARRY_ON_FROM_SECONDS,
	dayOf,
	eventSeconds,
	holdCurve,
	outputFor,
	SHORTEST_EFFORT_SECONDS,
	type DatedEfforts,
	type HoldCurve,
	type HoldPoint
} from '../../domain/compare';
import type { Recording } from '../../domain/model';
import type { RecordingSummary } from '../../domain/recording-summary';
import { trainedMinutes } from '../../domain/activity-summary';
import type { RecordingRepository, ThresholdHistoryRepository } from '../../domain/ports';
import { weighedEntries, type ThresholdEntry } from '../../domain/thresholds';
import { readCombinedProgress } from './progress';

export {
	outputFor,
	LONGEST_HOLD_SECONDS,
	SHORTEST_EFFORT_SECONDS,
	type HoldCurve
} from '../../domain/compare';

/*
 * The Time machine page: the athlete today beside the athlete of an earlier day. One read
 * gathers a year of saved summaries and dated thresholds; every day after that is worked out
 * from memory, so dragging along the year never touches storage.
 */

/** How far back the page goes. */
const YEAR_DAYS = 365;
/** A month, in days. */
const MONTH_DAYS = 30;
/** Hours a week are the mean of this many days. */
const HOURS_DAYS = 28;

/** Fitness, form and training time of one UTC day. */
export type DayTotals = Readonly<{
	/** The day, counted in days since 1970. */
	day: number;
	/** All-sports fitness (CTL); null before the first scored activity. */
	fitness: number | null;
	/** All-sports form (TSB); null before the first scored activity. */
	form: number | null;
	/** Minutes of every sport; null if an activity of that day has no duration. */
	minutes: number | null;
}>;
/** A value with the day it began to count. */
type Dated = Readonly<{ day: number; value: number }>;
/** A best over a fixed distance, as speed so that more is better. */
type DistanceBest = Readonly<{ metres: number; output: number }>;
/** The fixed-distance efforts of one activity on its UTC day. */
type DatedDistances = Readonly<{ day: number; points: readonly DistanceBest[] }>;
/** One day's measured distance; null when an activity that day did not measure it. */
type DailyMetres = Readonly<{ day: number; metres: number | null }>;

/**
 * One sport's measured bests and entered thresholds. Output is watts for a watts sport and
 * metres per second for a pace sport, so more is always better.
 */
export type SportPast = Readonly<{
	/** The sport. */
	sport: SportId;
	/** Whether the sport is measured in watts or in pace. */
	unit: SportDescriptor['unit'];
	/** The distance a displayed pace describes, in metres. */
	paceMetres: number;
	/** The best efforts, with their days. */
	efforts: readonly DatedEfforts[];
	/** The best efforts over fixed distances, with their days. */
	distances: readonly DatedDistances[];
	/** Measured metres per active day; days without an activity are absent. */
	dailyMetres: readonly DailyMetres[];
	/** Newest first. */
	thresholds: readonly Dated[];
}>;

/** Everything the page needs, read once. */
export type TimeMachine = Readonly<{
	/** Today, counted in days since 1970. */
	today: number;
	/** The first day to go back to; `today` when there is no earlier day. */
	from: number;
	/** One entry per day up to today, starting 27 days before `from` where history allows. */
	days: readonly DayTotals[];
	/** What is known about each sport. */
	sports: Readonly<Record<SportId, SportPast>>;
	/** Body weight in kg, newest first. */
	weights: readonly Dated[];
}>;

/** The part of a repository one query reads twice, answered from one list. */
const held = (rows: RecordingSummary[]): Pick<RecordingRepository, 'summaries'> => ({
	summaries: async () => rows
});

/** The best efforts of one activity. */
function effortsOf(record: Recording | undefined, unit: SportDescriptor['unit']): HoldPoint[] {
	const curve = unit === 'watts' ? record?.performance?.powerCurve : record?.performance?.paceCurve;
	return (curve ?? [])
		.filter(({ seconds, value }) => seconds >= SHORTEST_EFFORT_SECONDS[unit] && value > 0)
		.map(({ seconds, value }) => ({ seconds, output: unit === 'watts' ? value : 1000 / value }));
}

/** The fixed-distance efforts of one activity, as speed in metres per second. */
function distancesOf(record: Recording | undefined): DistanceBest[] {
	return (record?.performance?.distanceEfforts ?? [])
		.filter(({ metres, seconds }) => metres > 0 && seconds > 0)
		.map(({ metres, seconds }) => ({ metres, output: metres / seconds }));
}

/** The measured distance of one sport on each active day, without turning missing into zero. */
function dailyMetresOf(
	rows: readonly { row: RecordingSummary; day: number }[],
	sport: SportId
): DailyMetres[] {
	const days = new Map<number, number | null>();
	for (const { row, day } of rows) {
		if (sportId(row.sport) !== sport) continue;
		const before = days.get(day) ?? (days.has(day) ? null : 0);
		const own = row.summary?.distanceM ?? null;
		days.set(day, before === null || own === null ? null : before + own);
	}
	return [...days].map(([day, metres]) => ({ day, metres }));
}

/** The thresholds of one sport, newest first. */
function thresholdsOf(
	entries: readonly ThresholdEntry[],
	{ id, unit }: SportDescriptor
): readonly Dated[] {
	return entries
		.filter((entry) => sportId(entry.sport) === id)
		.sort((a, b) => b.effectiveFrom - a.effectiveFrom)
		.flatMap((entry) => {
			const value = unit === 'watts' ? entry.ftp : entry.paceSeconds;
			if (value === null || !(value > 0)) return [];
			return [{ day: dayOf(entry.effectiveFrom), value: unit === 'watts' ? value : 1000 / value }];
		});
}

/** Read what every day of the last year needs, from summaries and dated thresholds only. */
export const readTimeMachine =
	(
		recordings: RecordingRepository,
		thresholds: ThresholdHistoryRepository,
		clock: ClockPort,
		registry: SportRegistry = SPORTS
	) =>
	async (): Promise<Result<TimeMachine>> => {
		try {
			const [rows, entries] = await Promise.all([recordings.summaries(), thresholds.list()]);
			const progress = await readCombinedProgress(held(rows), clock, registry)();
			if (!progress.ok) return progress;
			const today = dayOf(clock.now());
			const yearAgo = today - YEAR_DAYS;

			const fitness = new Map(
				(progress.value.pmc[0]?.days ?? []).map(({ day, ctl }) => [day, ctl])
			);
			const form = new Map((progress.value.pmc[0]?.days ?? []).map(({ day, tsb }) => [day, tsb]));
			const real = rows
				.filter((row) => !row.simulated && row.recordedAt != null)
				.map((row) => ({ row, day: dayOf(row.recordedAt!) }))
				.filter(({ day }) => day <= today);
			// Curves only for the year and the 90 days its first day looks back on.
			const curves = new Map(
				(
					await recordings.many(
						real.filter(({ day }) => day > yearAgo - BEST_WINDOW_DAYS).map(({ row }) => row.id)
					)
				).map((row) => [row.id, row])
			);
			const minutes = new Map<number, number | null>();
			for (const { row, day } of real) {
				const before = minutes.get(day) ?? (minutes.has(day) ? null : 0);
				const own = trainedMinutes(row);
				minutes.set(day, before === null || own === null ? null : before + own);
			}

			const weights = weighedEntries(entries).map((entry) => ({
				day: dayOf(entry.effectiveFrom),
				value: entry.weightKg!
			}));
			const sports: Record<SportId, SportPast> = {};
			for (const descriptor of Object.values(registry)) {
				const { id, unit } = descriptor;
				sports[id] = {
					sport: id,
					unit,
					paceMetres: descriptor.paceMetres ?? 1000,
					thresholds: thresholdsOf(entries, descriptor),
					efforts: real
						.filter(({ row, day }) => sportId(row.sport) === id && day > yearAgo - BEST_WINDOW_DAYS)
						.map(({ row, day }) => ({ day, points: effortsOf(curves.get(row.id), unit) }))
						.filter(({ points }) => points.length > 0),
					distances: real
						.filter(({ row, day }) => sportId(row.sport) === id && day > yearAgo - BEST_WINDOW_DAYS)
						.map(({ row, day }) => ({ day, points: distancesOf(curves.get(row.id)) }))
						.filter(({ points }) => points.length > 0),
					dailyMetres: dailyMetresOf(real, id)
				};
			}

			// The year starts at the first fitness; without any, at the first known sport.
			const fit = [...fitness.keys()];
			const known = Object.values(sports).flatMap((past) => [
				...past.thresholds.map(({ day }) => day),
				...past.efforts.filter(proves).map(({ day }) => day)
			]);
			const start = fit.length ? Math.min(...fit) : Math.min(today, ...known);
			const from = Math.min(today, Math.max(yearAgo, start));

			const first = Math.min(from, ...real.map(({ day }) => day));
			const days: DayTotals[] = [];
			for (let day = Math.max(first, from - HOURS_DAYS + 1); day <= today; day++)
				days.push({
					day,
					fitness: fitness.get(day) ?? null,
					form: form.get(day) ?? null,
					minutes: minutes.has(day) ? minutes.get(day)! : 0
				});
			return ok({ today, from, days, sports, weights });
		} catch (error) {
			return err(`Cannot read your past: ${String(error)}`);
		}
	};

/* ---- one day ---- */

/** Whether these efforts say anything about long efforts, and so stand in for a threshold. */
function proves({ points }: DatedEfforts): boolean {
	return points.some(({ seconds }) => seconds >= CARRY_ON_FROM_SECONDS);
}

/** The newest value that counted on a day; null when there was none. */
const inEffect = (entries: readonly Dated[], day: number) =>
	entries.find((entry) => entry.day <= day)?.value ?? null;

/**
 * The athlete in one sport on one day. Null is unknown: never a later or a guessed value, except
 * the weight, which is today's when none that old is known.
 */
export type Side = Readonly<{
	/** The day, counted in days since 1970. */
	day: number;
	/** The FTP in watts, or the threshold speed in metres per second; null when unknown. */
	threshold: number | null;
	/** Body weight in kg; null when unknown. */
	weightKg: number | null;
	/** The weight is today's: none was known on this day. */
	todaysWeight: boolean;
	/** Best measured output per duration over the 90 days up to this day. */
	bests: readonly HoldPoint[];
	/** Best measured speed over each fixed distance of this sport; null when unknown. */
	distanceBests: readonly (Readonly<{ metres: number }> & { output: number | null })[];
	/** Null when the sport is not known on this day. */
	curve: HoldCurve | null;
}>;

/** A sport is known on a day with a threshold in effect or a measured best of 20 minutes or more. */
export function knownOn(past: SportPast, day: number): boolean {
	return (
		past.thresholds.some((entry) => entry.day <= day) ||
		past.efforts.some(
			(effort) => effort.day <= day && effort.day > day - BEST_WINDOW_DAYS && proves(effort)
		)
	);
}

/** The fixed distances compared for a sport; time-based sports keep their duration bests. */
const DISTANCE_BESTS: Partial<Record<SportId, readonly number[]>> = {
	swim: [100, 400, 1500],
	row: [500, 2000, 6000]
};

/** The best speed over one distance in the 90 days ending with `day`, that day included. */
function distanceBestOn(past: SportPast, day: number, metres: number): number | null {
	let best: number | null = null;
	for (const effort of past.distances) {
		if (effort.day > day || effort.day <= day - BEST_WINDOW_DAYS) continue;
		for (const point of effort.points)
			if (point.metres === metres && point.output > (best ?? 0)) best = point.output;
	}
	return best;
}

/** Describes the athlete on one day. */
export function sideOn(data: TimeMachine, sport: SportId, day: number): Side {
	const past = data.sports[sport]!;
	const threshold = inEffect(past.thresholds, day);
	const bests = bestsOn(past.efforts, day);
	const own = inEffect(data.weights, day);
	const weightKg = own ?? inEffect(data.weights, data.today);
	return {
		day,
		threshold,
		weightKg,
		todaysWeight: own === null && weightKg !== null,
		bests,
		distanceBests: (DISTANCE_BESTS[sport] ?? []).map((metres) => ({
			metres,
			output: distanceBestOn(past, day, metres)
		})),
		curve: knownOn(past, day) ? holdCurve(bests, threshold) : null
	};
}

/** The totals of one day. */
const totals = (data: TimeMachine, day: number): DayTotals | undefined =>
	data.days[day - (data.days[0]?.day ?? 0)];
/** Fitness on one day; null when unknown. */
export const fitnessOn = (data: TimeMachine, day: number) => totals(data, day)?.fitness ?? null;

/**
 * Fitness and form of one day, for the bottles: taller is fitter, fuller is fresher. Null when
 * the day is outside the read history; a day without a load keeps its decayed values.
 */
export function loadOn(data: TimeMachine, day: number): Pick<DayTotals, 'fitness' | 'form'> | null {
	const entry = totals(data, day);
	return entry ? { fitness: entry.fitness, form: entry.form } : null;
}

/** Mean hours a week over the 28 days up to `day`; null unless all of them are in the history. */
export function hoursOn(data: TimeMachine, day: number): number | null {
	let sum = 0;
	for (let back = 0; back < HOURS_DAYS; back++) {
		const minutes = totals(data, day - back)?.minutes ?? null;
		if (minutes === null) return null;
		sum += minutes;
	}
	return sum / 60 / (HOURS_DAYS / 7);
}

/** Mean kilometres a week in one sport over 28 days; null while any measurement is missing. */
export function kilometresOn(data: TimeMachine, sport: SportId, day: number): number | null {
	const past = data.sports[sport]!;
	let sum = 0;
	for (let back = 0; back < HOURS_DAYS; back++) {
		const ownDay = day - back;
		if (!totals(data, ownDay)) return null;
		const entry = past.dailyMetres.find((entry) => entry.day === ownDay);
		const metres = entry ? entry.metres : 0;
		if (metres === null) return null;
		sum += metres;
	}
	return sum / 1000 / (HOURS_DAYS / 7);
}

/** What the Numbers compare, top to bottom. More is better for each of them. */
export type Figure = Readonly<
	/** Fitness, weekly time or distance, or the threshold. */
	| { kind: 'fitness' | 'hours' | 'kilometres' | 'threshold'; value: number | null }
	/** A best over a fixed distance, as speed so that more is better. */
	| { kind: 'distance'; metres: number; value: number | null }
	/** The threshold per kg of body weight. */
	| { kind: 'perKg'; value: number | null; todaysWeight: boolean }
	/** The best effort of a number of seconds. */
	| { kind: 'best'; seconds: number; value: number | null }
>;
/** Which best efforts are compared, in seconds. */
const BEST_SECONDS = { watts: [5, 60, 300], pace: [60, 300, 1200] } as const;

/** Lists the numbers of one day. */
export function figuresOn(data: TimeMachine, sport: SportId, side: Side): Figure[] {
	const { unit } = data.sports[sport]!;
	const { threshold, weightKg, todaysWeight, day, distanceBests } = side;
	const swim = sport === 'swim';
	/** Water sports are compared over their own distances, the others over lengths of time. */
	const overDistance = distanceBests.length > 0;
	return [
		{ kind: 'fitness', value: fitnessOn(data, day) },
		swim
			? { kind: 'kilometres', value: kilometresOn(data, sport, day) }
			: { kind: 'hours', value: hoursOn(data, day) },
		{ kind: 'threshold', value: threshold },
		...(unit === 'watts' && !overDistance
			? [
					{
						kind: 'perKg',
						value: threshold === null || weightKg === null ? null : threshold / weightKg,
						todaysWeight: todaysWeight && threshold !== null
					} as const
				]
			: []),
		...(overDistance
			? distanceBests.map(({ metres, output }) => ({
					kind: 'distance' as const,
					metres,
					value: output
				}))
			: BEST_SECONDS[unit].map((seconds) => ({
					kind: 'best' as const,
					seconds,
					value: side.bests.find((best) => best.seconds === seconds)?.output ?? null
				})))
	];
}

/* ---- which days ---- */

/** The first day to go back to on which this sport is known; null if there is none. */
export function firstKnownDay(data: TimeMachine, sport: SportId): number | null {
	const past = data.sports[sport]!;
	const starts = [
		...past.thresholds.map(({ day }) => day),
		...past.efforts
			.filter((effort) => proves(effort) && effort.day + BEST_WINDOW_DAYS > data.from)
			.map(({ day }) => day)
	];
	const first = Math.max(data.from, Math.min(...starts));
	return first < data.today ? first : null;
}

/** The days the three buttons go to; null when the history does not reach that far. */
export type QuickDays = Readonly<{
	/** The day a year ago. */
	yearAgo: number | null;
	/** The fittest day, at least a month ago so it is never last week. */
	best: number | null;
	/** The day a month ago. */
	monthAgo: number | null;
}>;
/** Finds the days for the three buttons. */
export function quickDays(data: TimeMachine): QuickDays {
	/** The day when the history reaches that far; null otherwise. */
	const within = (day: number) => (day >= data.from ? day : null);
	const monthAgo = within(data.today - MONTH_DAYS);
	let best: DayTotals | null = null;
	for (const day of data.days) {
		if (day.day < data.from || monthAgo === null || day.day > monthAgo) continue;
		if (day.fitness !== null && day.fitness > (best?.fitness ?? 0)) best = day;
	}
	return { yearAgo: within(data.today - YEAR_DAYS), best: best?.day ?? null, monthAgo };
}

/* ---- climbs and races ---- */

/** A known road. `up` is null for a flat one. */
export type Place = Readonly<{
	/** The unique name of the place. */
	id: string;
	/** Its name on screen. */
	name: string;
	/** Its length, in metres. */
	metres: number;
	/** Metres climbed; null for a flat road. */
	up: number | null;
	/** The climb catalogue's entry the length and gain are from. */
	climbId?: string;
}>;

/** A bike with bottles and tools. */
const BIKE_KG = 9;
/** How much the tyres slow a bike down. */
const TYRES = 0.005;
/** Drag area: hands on the tops uphill, on the drops on the flat. */
const DRAG = { climb: 0.36, flat: 0.3 };

/** The roads and races to compare on. */
const PLACES: Readonly<Record<SportId, readonly Place[]>> = {
	ride: [
		{
			id: 'ventoux',
			name: 'Mont Ventoux',
			metres: 21000,
			up: 1569,
			climbId: 'cycletrip:mont-ventoux:from-b-doin'
		},
		{
			id: 'alpe',
			name: "Alpe d'Huez",
			metres: 14400,
			up: 1103,
			climbId: 'cycletrip:alpe-dhuez:from-le-bourg-d-oisans'
		},
		{
			id: 'galibier',
			name: 'Col du Galibier',
			metres: 17000,
			up: 1168,
			climbId: 'cycletrip:col-du-galibier:from-valloire'
		},
		{ id: 'huy', name: 'Mur de Huy', metres: 1391, up: 128, climbId: 'tmw:ardennes:mur-de-huy' },
		{ id: 'flat', name: '40 km flat', metres: 40000, up: null }
	],
	run: [
		{ id: 'five', name: '5 km', metres: 5000, up: null },
		{ id: 'ten', name: '10 km', metres: 10000, up: null },
		{ id: 'halfway', name: 'Half marathon', metres: 21097.5, up: null },
		{ id: 'city', name: 'Marathon', metres: 42195, up: null }
	],
	swim: [
		{ id: 'swim1500', name: '1,500 m', metres: 1500, up: null },
		{ id: 'open3', name: '3 km', metres: 3000, up: null },
		{ id: 'open5', name: '5 km', metres: 5000, up: null }
	],
	row: [
		{ id: 'row2000', name: '2,000 m', metres: 2000, up: null },
		{ id: 'head', name: '6 km', metres: 6000, up: null },
		{ id: 'rowhalf', name: 'Half marathon', metres: 21097.5, up: null }
	]
};

/** The places with another name in French and Dutch. */
const PLACE_NAMES: Partial<Record<Locale, Readonly<Record<string, string>>>> = {
	fr: {
		flat: '40 km de plat',
		halfway: 'Semi-marathon',
		swim1500: '1 500 m',
		row2000: '2 000 m',
		rowhalf: 'Semi-marathon'
	},
	nl: {
		flat: '40 km vlak',
		halfway: 'Halve marathon',
		swim1500: '1.500 m',
		row2000: '2.000 m',
		rowhalf: 'Halve marathon'
	}
};

/** The roads of a sport; none for a sport nobody chose roads for. */
export const placesFor = (sport: SportId): readonly Place[] => {
	const names = PLACE_NAMES[getLocale()];
	return (Object.hasOwn(PLACES, sport) ? PLACES[sport]! : []).map((place) =>
		names?.[place.id] ? { ...place, name: names[place.id]! } : place
	);
};

/**
 * Whether the athlete's weight changes the times of a sport: only on the bike. A run goes by its
 * pace, and on a rowing machine the watts alone give the speed.
 */
export const weightCounts = ({ unit, sport }: Pick<SportPast, 'unit' | 'sport'>): boolean =>
	unit === 'watts' && sport !== 'row';

/** Estimated seconds for a place at the hardest even effort; null when a value is missing. */
export function placeSeconds(past: SportPast, side: Side, place: Place): number | null {
	const { curve, weightKg } = side;
	if (!curve) return null;
	if (past.unit === 'pace') return eventSeconds(curve, place.metres, (speed) => speed);
	if (!weightCounts(past)) return eventSeconds(curve, place.metres, rowingSpeed);
	if (weightKg === null) return null;
	const { metres, up } = place;
	const grade = up === null ? 0 : (100 * up) / Math.sqrt(metres * metres - up * up);
	const road = {
		massKg: weightKg + BIKE_KG,
		crr: TYRES,
		cdA: up === null ? DRAG.flat : DRAG.climb
	};
	return eventSeconds(curve, metres, (watts) => {
		const speed = speedFromPower(watts, grade, road);
		return speed.ok ? speed.value / 3.6 : null;
	});
}

/* ---- power and pace ---- */

/** What the athlete holds for a duration. */
export type Output = Readonly<{
	/** Watts, or metres per second. */
	output: number;
	/** True for a best effort of exactly this duration; otherwise it is read off the curve. */
	measured: boolean;
}>;

/** The output of one day for a duration; null where the day's curve has no answer. */
export function outputAt({ curve, bests }: Side, seconds: number): Output | null {
	const output = curve && outputFor(curve, seconds);
	if (output === null) return null;
	return {
		output,
		measured: bests.some((best) => best.seconds === seconds && best.output === output)
	};
}
