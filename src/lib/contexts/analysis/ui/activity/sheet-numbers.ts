// SPDX-License-Identifier: Apache-2.0
/**
 * @file Gathers the numbers that the page of an activity shows.
 */

import { formatClock, formatSpan } from '$lib/shared-kernel/units';
import type {
	ActivityDetailDto,
	CurveRow,
	PowerBands
} from '../../application/queries/activity-detail';
import type {
	BestSpan,
	MeasuredSummary,
	TimeSpan
} from '../../application/queries/activity-streams';
import { firstWatt } from '../../application/queries/zones';
import type { TrainingZone } from '../../application/dto';
import {
	countsStrokes,
	distanceText,
	hundredths,
	paceOf,
	paceOver,
	paceUnit,
	show,
	signed,
	tenths,
	text,
	whole
} from './sheet-format';
import { messages } from '../messages';
import type { Messages } from '../messages';

/** The activity's totals: the stored summary, else what the GPS track adds up to. */
export type SheetTotals = Readonly<{
	/** Seconds; null when unknown. */
	seconds: number | null;
	/** Kilometres; null when unknown. */
	distanceKm: number | null;
	/** Metres climbed; null when unknown. */
	climbedM: number | null;
	/** km/h */
	speed: number | null;
}>;

/** Prefer the imported or saved summary, so the page agrees with the activity list. */
export function sheetTotals(
	detail: Pick<ActivityDetailDto, 'recording' | 'activeSeconds'>,
	track: Readonly<{ metres: number; climbedM: number | null }> | null
): SheetTotals {
	const summary = detail.recording.summary;
	const seconds = detail.activeSeconds ?? summary?.movingSeconds ?? null;
	const metres = summary?.distanceM ?? track?.metres ?? null;
	return {
		seconds,
		distanceKm: metres === null ? null : metres / 1000,
		climbedM: summary?.elevationGainM ?? track?.climbedM ?? null,
		speed: summary?.avgSpeedKmh ?? (metres !== null && seconds ? (metres / seconds) * 3.6 : null)
	};
}

/** One label and value of the headline or the full list. */
export type NamedNumber = readonly [name: string, value: string];

/** The numbers under the title: the key stats at a glance, the way Strava leads with them. */
export function headline(
	detail: Pick<ActivityDetailDto, 'recording' | 'sport'>,
	totals: SheetTotals,
	measured: MeasuredSummary | null
): NamedNumber[] {
	const m = messages();
	const pace = paceOver(detail.sport);
	const summary = detail.recording.summary;
	const power = measured?.avgPower ?? summary?.avgPower ?? null;
	const hr = measured?.avgHr ?? summary?.avgHr ?? null;
	const time: NamedNumber = [m.stat_time, formatClock(totals.seconds)];

	// Water is flat: distance, time and pace, in a pool or on a machine too, then the first
	// that is known of power, heart rate and the load.
	if (detail.sport?.level)
		return [
			[m.stat_distance, distanceText(metresOf(totals), pace)],
			time,
			[m.stat_pace, text(show('speed', totals.speed, pace))],
			power !== null
				? [m.stat_power, text(show('power', power, false))]
				: hr !== null
					? [m.stat_heart_rate, text(show('hr', hr, false))]
					: [m.stat_load, whole(loadOf(detail.recording))]
		];

	// Outdoor: distance, time, speed, climbing, then power or heart rate.
	if (totals.distanceKm !== null && detail.recording.trackId) {
		const stats: NamedNumber[] = [
			[m.stat_distance, `${tenths(totals.distanceKm)} km`],
			time,
			[pace ? m.stat_pace : m.stat_speed, text(show('speed', totals.speed, pace))],
			[m.stat_climbing, text(show('elevation', totals.climbedM, false))]
		];
		if (power !== null) stats.push([m.stat_power, text(show('power', power, false))]);
		else if (hr !== null) stats.push([m.stat_heart_rate, text(show('hr', hr, false))]);
		return stats;
	}

	// Indoor: time, the effort, normalized power when known, and the load.
	const stats: NamedNumber[] = [time];
	if (power !== null) {
		stats.push([m.stat_power, text(show('power', power, false))]);
		if (measured?.normalizedPower != null)
			stats.push([m.stat_normalized, text(show('power', measured.normalizedPower, false))]);
	} else if (hr !== null) {
		stats.push([m.stat_heart_rate, text(show('hr', hr, false))]);
	} else {
		// Neither power nor heart rate was measured; the absence shows, never a zero.
		stats.push([m.stat_power, '--']);
	}
	stats.push([m.stat_load, whole(loadOf(detail.recording))]);
	return stats;
}

/** The distance in metres; null when unknown. */
const metresOf = ({ distanceKm }: SheetTotals) => (distanceKm === null ? null : distanceKm * 1000);

/** The training load; null when unknown. */
const loadOf = (recording: ActivityDetailDto['recording']) =>
	recording.tss ?? recording.performance?.tss ?? null;

/** Numbers about one thing; `note` says why one of them is missing when that is known. */
export type NumberGroup = Readonly<{
	/** The name of the group. */
	name: string;
	/** The names with their values. */
	rows: readonly NamedNumber[];
	/** Why a number is missing. */
	note?: string;
}>;

/** Every number of the activity, grouped by what it is about. Missing ones read `--`. */
export function numberGroups(
	detail: ActivityDetailDto,
	totals: SheetTotals,
	measured: MeasuredSummary | null
): NumberGroup[] {
	const m = messages();
	const { recording, notes } = detail;
	const pace = paceOver(detail.sport);
	/** Water is flat. */
	const level = !!detail.sport?.level;
	/** A swim is measured without a cadence. */
	const swim = detail.sport?.id === 'swim';
	/** A rower's cadence counts strokes. */
	const strokes = countsStrokes(pace);
	const summary = recording.summary;
	/** Writes a speed, or a pace for a run. */
	const speed = (value: number | null | undefined) => text(show('speed', value, pace));
	const power = measured?.avgPower ?? summary?.avgPower ?? null;
	const groups: NumberGroup[] = [
		{
			name: m.time_and_distance,
			rows: [
				[m.stat_time, formatClock(totals.seconds)],
				[m.stat_distance, distanceText(metresOf(totals), pace)],
				...(level
					? []
					: ([
							[m.stat_climbing, text(show('elevation', totals.climbedM, false))]
						] as NamedNumber[])),
				[pace ? m.stat_average_pace : m.stat_average_speed, speed(totals.speed)],
				[pace ? m.stat_fastest_pace : m.stat_top_speed, speed(measured?.maxSpeed)]
			]
		}
	];
	if (power !== null)
		groups.push({
			name: m.stat_power,
			rows: [
				[m.stat_average_power, text(show('power', power, false))],
				[m.stat_normalized_power, text(show('power', measured?.normalizedPower, false))],
				[m.stat_highest_power, text(show('power', measured?.maxPower, false))],
				[m.stat_variability, hundredths(measured?.variability)],
				[m.stat_work, withUnit(whole(measured?.workKj ?? summary?.workKj), 'kJ')]
			]
		});
	groups.push({
		name: swim ? m.stat_heart_rate : strokes ? m.heart_and_strokes : m.heart_and_cadence,
		rows: [
			[m.stat_average_hr, text(show('hr', measured?.avgHr ?? summary?.avgHr, false))],
			[m.stat_highest_hr, text(show('hr', measured?.maxHr, false))],
			[m.heart_rate_drift, percent(tenths(recording.performance?.decoupling))],
			...(swim
				? []
				: ([
						[
							strokes ? m.stat_average_stroke_rate : m.stat_average_cadence,
							text(show('cadence', measured?.avgCadence, pace))
						]
					] as NamedNumber[]))
		]
	});
	const used: NamedNumber[] = [];
	if (notes?.ftp.value != null) used.push([m.ftp_used, `${whole(notes.ftp.value)} W`]);
	if (notes?.paceSeconds.value != null)
		used.push([
			m.threshold_pace_used,
			`${paceOf(3600 / notes.paceSeconds.value, pace || 1000)} ${paceUnit(pace || 1000)}`
		]);
	if (notes?.hr.value != null) used.push([m.threshold_hr_used, `${whole(notes.hr.value)} bpm`]);
	const eddington = recording.performance?.eddington;
	groups.push({
		name: m.training_load,
		rows: [
			[m.stat_load, whole(loadOf(recording))],
			...(power === null
				? []
				: ([[m.stat_intensity, hundredths(measured?.intensity)]] as NamedNumber[])),
			...(used.length ? used : ([[m.threshold_used, '--']] as NamedNumber[])),
			...(eddington == null ? [] : ([[m.eddington, whole(eddington)]] as NamedNumber[]))
		],
		...(loadOf(recording) === null &&
			recording.performance?.loadReason && { note: recording.performance.loadReason })
	});
	return groups;
}

/** A number with its unit; "--" stays alone. */
const withUnit = (value: string, unit: string) => (value === '--' ? value : `${value} ${unit}`);
/** A number with a percent sign; "--" stays alone. */
const percent = (value: string) => (value === '--' ? value : `${value}%`);

/** One bar of time in zones: name and range in text, the hue only as an extra cue. */
export type ZoneBar = Readonly<{
	/** The unique name of the zone. */
	id: string;
	/** The name on screen. */
	name: string;
	/** From where to where the zone goes, in words. */
	range: string;
	/** Seconds in the zone. */
	seconds: number;
	/** 0..1 of the longest zone. */
	share: number;
	/** Index into the zone hues, 1 to 7. */
	hue: number;
}>;

/** Short names that fit beside a bar, as keys into the catalog's zone words; the hue stays here. */
const POWER_NAMES: Readonly<Record<string, readonly [zone: keyof Messages['zones'], hue: number]>> =
	{
		z1z2: ['endurance', 2],
		z1: ['recovery', 1],
		z2: ['endurance', 2],
		z3: ['tempo', 3],
		z4: ['threshold', 4],
		z5plus: ['vo2max', 5],
		z5: ['vo2max', 5],
		z6: ['anaerobic', 6],
		z7: ['sprint', 7]
	};
/** The names of the heart rate zones, as keys into the catalog's zone words. */
const HEART_NAMES: readonly (keyof Messages['zones'])[] = [
	'recovery',
	'aerobic',
	'tempo',
	'threshold',
	'above',
	'vo2max',
	'anaerobic'
];

/** Each time as a part of the longest, from 0 to 1. */
const shares = (seconds: readonly number[]) => {
	const longest = Math.max(1, ...seconds);
	return seconds.map((value) => value / longest);
};

/** "200 to 238", "0 to 145" for the lowest zone, "397 and up" for the highest. */
const between = (low: number | null, high: number | null) => {
	const m = messages();
	return high === null ? m.and_up(String(low ?? 0)) : m.between(String(low ?? 0), String(high));
};

/** Time in power zones, in watts of the FTP the analysis used or in % without one. */
export function powerZoneBars(bands: PowerBands, ftp: number | null): ZoneBar[] {
	const m = messages();
	const seconds = bands.bands.map(({ minutes }) => minutes * 60);
	const size = shares(seconds);
	return bands.bands.map((band, i) => {
		/** The first watt of a zone. */
		const from = (limit: number) => (ftp === null ? limit + 1 : firstWatt(limit, ftp));
		const low = band.fromPercent === null ? null : from(band.fromPercent);
		const high = band.toPercent === null ? null : from(band.toPercent) - 1;
		const entry = POWER_NAMES[band.id];
		return {
			id: band.id,
			name: entry ? m.zones[entry[0]] : band.name,
			range: `${between(low, high)}${ftp === null ? '%' : ''}`,
			seconds: seconds[i],
			share: size[i],
			hue: entry ? entry[1] : 1
		};
	});
}

/** Time in heart rate zones, for an activity without power. */
export function heartZoneBars(
	zones: readonly TrainingZone[],
	seconds: readonly number[]
): ZoneBar[] {
	const m = messages();
	const size = shares(seconds);
	return zones.map((zone, i) => {
		const key = HEART_NAMES[i];
		return {
			id: zone.id,
			name: key ? m.zones[key] : zone.name,
			range: between(zone.low, zone.high),
			seconds: seconds[i],
			share: size[i],
			hue: i + 1
		};
	});
}

/** Durations the page lists, out of the longer stored curve. */
export const EFFORT_SECONDS: readonly number[] = [5, 30, 60, 300, 600, 1200, 3600];

/** One best effort beside the best of the weeks before. */
export type EffortRow = Readonly<{
	/** The unique name of the effort. */
	id: string;
	/** How long it lasted, in words. */
	label: string;
	/** The power, as text. */
	watts: string;
	/** "+11 W, best", "97%", or `--` when nothing earlier compares. */
	note: string;
	/** 0..1 of the earlier best; 1 when this is the best; null when nothing compares. */
	share: number | null;
	/** Whether this beats the weeks before. */
	best: boolean;
	/** Where it happened; null until the samples answered, or without samples. */
	span: TimeSpan | null;
}>;

/** The stored power curve at the listed durations, with where each effort happened. */
export function effortRows(curve: readonly CurveRow[], spans: readonly BestSpan[]): EffortRow[] {
	const m = messages();
	return EFFORT_SECONDS.flatMap((seconds) => {
		const row = curve.find((candidate) => candidate.seconds === seconds);
		if (!row) return [];
		const best = row.best !== null && row.value > row.best;
		const found = spans.find((span) => span.seconds === seconds);
		return [
			{
				id: `best-${seconds}`,
				label: formatSpan(seconds),
				watts: text(show('power', row.value, false)),
				note:
					row.best === null
						? '--'
						: best
							? m.best_note(signed(row.value - row.best))
							: `${Math.round((row.value / row.best) * 100)}%`,
				share: row.best === null ? null : Math.min(1, row.value / row.best),
				best,
				span: found ? { from: found.from, to: found.to } : null
			}
		];
	});
}
