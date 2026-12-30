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
import { hundredths, show, signed, tenths, text, whole } from './sheet-format';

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
	const pace = detail.sport?.unit === 'pace';
	const summary = detail.recording.summary;
	const power = measured?.avgPower ?? summary?.avgPower ?? null;
	const hr = measured?.avgHr ?? summary?.avgHr ?? null;
	const time: NamedNumber = ['Time', formatClock(totals.seconds)];

	// Outdoor: distance, time, speed, climbing, then power or heart rate.
	if (totals.distanceKm !== null && detail.recording.trackId) {
		const stats: NamedNumber[] = [
			['Distance', `${tenths(totals.distanceKm)} km`],
			time,
			[pace ? 'Pace' : 'Speed', text(show('speed', totals.speed, pace))],
			['Climbing', text(show('elevation', totals.climbedM, false))]
		];
		if (power !== null) stats.push(['Power', text(show('power', power, false))]);
		else if (hr !== null) stats.push(['Heart rate', text(show('hr', hr, false))]);
		return stats;
	}

	// Indoor: time, the effort, normalized power when known, and the load.
	const stats: NamedNumber[] = [time];
	if (power !== null) {
		stats.push(['Power', text(show('power', power, false))]);
		if (measured?.normalizedPower != null)
			stats.push(['Normalized', text(show('power', measured.normalizedPower, false))]);
	} else if (hr !== null) {
		stats.push(['Heart rate', text(show('hr', hr, false))]);
	} else {
		// Neither power nor heart rate was measured; the absence shows, never a zero.
		stats.push(['Power', '--']);
	}
	stats.push(['Load', whole(loadOf(detail.recording))]);
	return stats;
}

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
	const { recording, notes } = detail;
	const pace = detail.sport?.unit === 'pace';
	const summary = recording.summary;
	/** Writes a speed, or a pace for a run. */
	const speed = (value: number | null | undefined) => text(show('speed', value, pace));
	const power = measured?.avgPower ?? summary?.avgPower ?? null;
	const groups: NumberGroup[] = [
		{
			name: 'Time and distance',
			rows: [
				['Time', formatClock(totals.seconds)],
				['Distance', totals.distanceKm === null ? '--' : `${tenths(totals.distanceKm)} km`],
				['Climbing', text(show('elevation', totals.climbedM, false))],
				[pace ? 'Average pace' : 'Average speed', speed(totals.speed)],
				[pace ? 'Fastest pace' : 'Top speed', speed(measured?.maxSpeed)]
			]
		}
	];
	if (power !== null)
		groups.push({
			name: 'Power',
			rows: [
				['Average power', text(show('power', power, false))],
				['Normalized power', text(show('power', measured?.normalizedPower, false))],
				['Highest power', text(show('power', measured?.maxPower, false))],
				['Variability', hundredths(measured?.variability)],
				['Work', withUnit(whole(measured?.workKj ?? summary?.workKj), 'kJ')]
			]
		});
	groups.push({
		name: 'Heart and cadence',
		rows: [
			['Average heart rate', text(show('hr', measured?.avgHr ?? summary?.avgHr, false))],
			['Highest heart rate', text(show('hr', measured?.maxHr, false))],
			['Heart rate drift', percent(tenths(recording.performance?.decoupling))],
			['Average cadence', text(show('cadence', measured?.avgCadence, false))]
		]
	});
	const used: NamedNumber[] = [];
	if (notes?.ftp.value != null) used.push(['FTP used', `${whole(notes.ftp.value)} W`]);
	if (notes?.paceSeconds.value != null)
		used.push(['Threshold pace used', `${formatClock(notes.paceSeconds.value)} /km`]);
	if (notes?.hr.value != null)
		used.push(['Threshold heart rate used', `${whole(notes.hr.value)} bpm`]);
	const eddington = recording.performance?.eddington;
	groups.push({
		name: 'Training load',
		rows: [
			['Load', whole(loadOf(recording))],
			...(power === null
				? []
				: ([['Intensity', hundredths(measured?.intensity)]] as NamedNumber[])),
			...(used.length ? used : ([['Threshold used', '--']] as NamedNumber[])),
			...(eddington == null ? [] : ([['Eddington', whole(eddington)]] as NamedNumber[]))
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

/** Short names that fit beside a bar; the full names are under "Charts and tables". */
const POWER_NAMES: Readonly<Record<string, readonly [name: string, hue: number]>> = {
	z1z2: ['Endurance', 2],
	z1: ['Recovery', 1],
	z2: ['Endurance', 2],
	z3: ['Tempo', 3],
	z4: ['Threshold', 4],
	z5plus: ['VO₂max', 5],
	z5: ['VO₂max', 5],
	z6: ['Anaerobic', 6],
	z7: ['Sprint', 7]
};
/** The names of the heart rate zones. */
const HEART_NAMES: readonly string[] = [
	'Recovery',
	'Aerobic',
	'Tempo',
	'Threshold',
	'Above',
	'VO₂max',
	'Anaerobic'
];

/** Each time as a part of the longest, from 0 to 1. */
const shares = (seconds: readonly number[]) => {
	const longest = Math.max(1, ...seconds);
	return seconds.map((value) => value / longest);
};

/** "200 to 238", "0 to 145" for the lowest zone, "397 and up" for the highest. */
const between = (low: number | null, high: number | null) =>
	high === null ? `${low ?? 0} and up` : `${low ?? 0} to ${high}`;

/** Time in power zones, in watts of the FTP the analysis used or in % without one. */
export function powerZoneBars(bands: PowerBands, ftp: number | null): ZoneBar[] {
	const seconds = bands.bands.map(({ minutes }) => minutes * 60);
	const size = shares(seconds);
	return bands.bands.map((band, i) => {
		/** The first watt of a zone. */
		const from = (limit: number) => (ftp === null ? limit + 1 : firstWatt(limit, ftp));
		const low = band.fromPercent === null ? null : from(band.fromPercent);
		const high = band.toPercent === null ? null : from(band.toPercent) - 1;
		const [name, hue] = POWER_NAMES[band.id] ?? [band.name, 1];
		return {
			id: band.id,
			name,
			range: `${between(low, high)}${ftp === null ? '%' : ''}`,
			seconds: seconds[i],
			share: size[i],
			hue
		};
	});
}

/** Time in heart rate zones, for an activity without power. */
export function heartZoneBars(
	zones: readonly TrainingZone[],
	seconds: readonly number[]
): ZoneBar[] {
	const size = shares(seconds);
	return zones.map((zone, i) => ({
		id: zone.id,
		name: HEART_NAMES[i] ?? zone.name,
		range: between(zone.low, zone.high),
		seconds: seconds[i],
		share: size[i],
		hue: i + 1
	}));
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
							? `${signed(row.value - row.best)} W, best`
							: `${Math.round((row.value / row.best) * 100)}%`,
				share: row.best === null ? null : Math.min(1, row.value / row.best),
				best,
				span: found ? { from: found.from, to: found.to } : null
			}
		];
	});
}
