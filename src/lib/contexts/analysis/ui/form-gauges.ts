// SPDX-License-Identifier: Apache-2.0
import type { PmcSeries } from '../application/queries/progress';

/**
 * The time ranges the fitness chart offers, counted back from today: a short label for the
 * switch, a name for sentences.
 */
export const PMC_RANGES = [
	{ id: '6w', label: '6 wk', name: '6 weeks', days: 42 },
	{ id: '3m', label: '3 mo', name: '3 months', days: 91 },
	{ id: '6m', label: '6 mo', name: '6 months', days: 182 },
	{ id: '1y', label: '1 yr', name: 'year', days: 365 },
	{ id: 'all', label: 'All', name: 'history', days: null }
] as const;
/** A time range the PMC chart on Athlete can show. */
export type PmcRange = (typeof PMC_RANGES)[number]['id'];

/**
 * Each series cut to the days of the range, up to and including `today` (a UTC day number).
 * Series left without a day are dropped, so an empty result means no load in the range.
 */
export function pmcWindow(
	series: readonly PmcSeries[],
	range: PmcRange,
	today: number
): PmcSeries[] {
	const days = PMC_RANGES.find((option) => option.id === range)?.days ?? null;
	const first = days === null ? -Infinity : today - days + 1;
	return series
		.map((entry) => ({
			method: entry.method,
			days: entry.days.filter((day) => day.day >= first && day.day <= today)
		}))
		.filter((entry) => entry.days.length > 0);
}

/** Join names as a sentence list: "A", "A and B", "A, B and C". */
const sentenceList = (names: readonly string[]) =>
	names.length < 2 ? (names[0] ?? '') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`;

/**
 * Say what the all-sports chart added up, so a sum of differently measured loads is never
 * presented as one sport's load: "Ride and Run load (powerTSS and rTSS)".
 */
export function combinedSource(
	sports: readonly string[],
	methods: readonly string[],
	label: (sport: string) => string
): string {
	return `${sentenceList(sports.map(label))} load (${sentenceList(methods)})`;
}

/**
 * Say that the estimate leaves out activities without a load score, so it reads low by an
 * unknown amount: "without 1 activity that has no load". Empty when none were left out.
 */
export function leftOutNote(count: number | undefined): string {
	if (!count || count <= 0) return '';
	return count === 1
		? 'without 1 activity that has no load'
		: `without ${count} activities that have no load`;
}

/** Training status classification based on fitness, fatigue and their trends. */
export type TrainingStatus =
	| 'detrained'
	| 'rebuilding'
	| 'maintaining'
	| 'building'
	| 'peaking'
	| 'overreaching'
	| 'recovering';

/**
 * Classify the athlete's current training status from PMC values and trends.
 * Based on the relationship between fitness (CTL), fatigue (ATL) and form (TSB),
 * plus the direction of fitness change over the past week.
 *
 * This is a heuristic summary, not a medical assessment.
 */
export function classifyTrainingStatus(
	ctl: number | null,
	atl: number | null,
	tsb: number | null,
	ctlWeekAgo: number | null
): { status: TrainingStatus; label: string; description: string } | null {
	if (ctl === null || atl === null || tsb === null) return null;

	const ramp = ctlWeekAgo !== null ? ctl - ctlWeekAgo : 0;
	const fatigueRatio = ctl > 0 ? atl / ctl : 0;

	// Detrained: very low fitness
	if (ctl < 10) {
		return {
			status: 'detrained',
			label: 'Detrained',
			description: 'Fitness is very low. Start with easy, consistent training to rebuild.'
		};
	}

	// Overreaching: very high fatigue relative to fitness, negative form
	if (fatigueRatio > 1.5 && tsb < -20) {
		return {
			status: 'overreaching',
			label: 'Overreaching',
			description: 'Fatigue is very high relative to fitness. Prioritize recovery.'
		};
	}

	// Recovering: fatigue dropping fast, form improving
	if (fatigueRatio < 0.8 && tsb > 10 && ramp < 0) {
		return {
			status: 'recovering',
			label: 'Recovering',
			description: 'Fatigue is clearing and form is improving. Fitness is maintained.'
		};
	}

	// Peaking: high fitness, low fatigue, positive form
	if (ctl >= 40 && fatigueRatio < 0.8 && tsb > 5) {
		return {
			status: 'peaking',
			label: 'Peaking',
			description: 'High fitness with low fatigue. Good condition for performance.'
		};
	}

	// Building: fitness rising steadily
	if (ramp > 1) {
		return {
			status: 'building',
			label: 'Building',
			description: 'Fitness is increasing. Training load is being absorbed well.'
		};
	}

	// Rebuilding: fitness rising from a low base
	if (ramp > 0 && ctl < 30) {
		return {
			status: 'rebuilding',
			label: 'Rebuilding',
			description: 'Fitness is returning after a break. Keep the ramp gradual.'
		};
	}

	// Default: maintaining
	return {
		status: 'maintaining',
		label: 'Maintaining',
		description: 'Fitness is stable. Current training load is being sustained.'
	};
}

/** A stretch of a gauge's scale, 0 to 1, drawn in one zone colour (1 to 7). */
export type GaugeBand = Readonly<{ from: number; to: number; zone: number }>;

/**
 * One gauge: the value as shown, where its marker sits on the scale (0 to 1, null without a
 * value), the status in words and the bands behind it. Null values show `--` and no marker.
 */
export type Gauge = Readonly<{
	value: number | null;
	position: number | null;
	status: string | null;
	bands: readonly GaugeBand[];
}>;

type Band = Readonly<{ below: number; status: string; zone: number }>;

/** Place `value` on a scale from `min` to `max`, clamped to its ends. */
const place = (value: number, min: number, max: number) =>
	Math.min(1, Math.max(0, (value - min) / (max - min)));

/** The bands of a banded scale as stretches of 0 to 1, for drawing. */
function stretches(bands: readonly Band[], min: number, max: number): GaugeBand[] {
	let from = 0;
	return bands.map((band) => {
		const to = place(band.below, min, max);
		const stretch = { from, to, zone: band.zone };
		from = to;
		return stretch;
	});
}

const statusOf = (bands: readonly Band[], value: number) =>
	(bands.find((band) => value < band.below) ?? bands[bands.length - 1]!).status;

/**
 * Form as a share of fitness, in %: the bands Intervals.icu draws on its fitness chart.
 * A share keeps the bands meaningful at any fitness, where a fixed TSB would not.
 */
const FORM_MIN = -50;
const FORM_MAX = 40;
const FORM_BANDS: readonly Band[] = [
	{ below: -30, status: 'High risk', zone: 6 },
	{ below: -10, status: 'Optimal training', zone: 3 },
	{ below: 5, status: 'Grey zone', zone: 1 },
	{ below: 20, status: 'Fresh', zone: 2 },
	{ below: Infinity, status: 'Transition', zone: 4 }
];

/**
 * Fatigue against fitness: the acute:chronic load ratio (Gabbett 2016). Under 0.8 the recent
 * load is below what the rider is used to; above 1.5 it is a sharp rise.
 */
const FATIGUE_MAX = 2;
const FATIGUE_BANDS: readonly Band[] = [
	{ below: 0.8, status: 'Recovered', zone: 2 },
	{ below: 1.3, status: 'Balanced', zone: 3 },
	{ below: 1.5, status: 'High', zone: 5 },
	{ below: Infinity, status: 'Very high', zone: 6 }
];

/**
 * Fitness change over 7 days, the ramp rate. Coaches commonly keep it under about 8 a week;
 * within ±1 it counts as steady.
 */
const RAMP_FAST = 8;
const RAMP_STEADY = 1;
/**
 * Form and fatigue are read against fitness; below this a share or ratio of a near-zero number
 * says nothing (a first ride would read "High risk"), so they get no status yet.
 */
const MIN_FITNESS = 5;

type Day = PmcSeries['days'][number];

/**
 * The three gauges for the newest day of a series: fitness (CTL) with its 7-day trend on a
 * scale up to the highest fitness in the series, form (TSB) placed by its share of fitness,
 * and fatigue (ATL) by its ratio to fitness. Under a fitness of 5 the form and fatigue
 * statuses and markers stay null: their bands are relative to it.
 */
export function formGauges(days: readonly Day[]): {
	fitness: Gauge;
	form: Gauge;
	fatigue: Gauge;
} {
	const last = days[days.length - 1];
	const ctl = last?.ctl ?? null;
	const atl = last?.atl ?? null;
	const tsb = last?.tsb ?? null;
	// The scale ends at the next ten above the highest fitness, at least 50.
	const peak = Math.max(50, ...days.map((day) => day.ctl ?? 0));
	const top = Math.ceil(peak / 10) * 10;
	const weekAgo = last ? days.find((day) => day.day === last.day - 7) : undefined;
	const ramp = ctl !== null && weekAgo?.ctl != null ? ctl - weekAgo.ctl : null;
	const trend =
		ramp === null
			? null
			: ramp > RAMP_FAST
				? 'Building fast'
				: ramp > RAMP_STEADY
					? 'Building'
					: ramp < -RAMP_STEADY
						? 'Declining'
						: 'Steady';
	const relative = ctl !== null && ctl >= MIN_FITNESS;
	const share = relative && tsb !== null ? (tsb / ctl) * 100 : null;
	const ratio = relative && atl !== null ? atl / ctl : null;
	return {
		fitness: {
			value: ctl,
			position: ctl === null ? null : place(ctl, 0, top),
			status: trend,
			bands: [{ from: 0, to: 1, zone: 2 }]
		},
		form: {
			value: tsb,
			position: share === null ? null : place(share, FORM_MIN, FORM_MAX),
			status: share === null ? null : statusOf(FORM_BANDS, share),
			bands: stretches(FORM_BANDS, FORM_MIN, FORM_MAX)
		},
		fatigue: {
			value: atl,
			position: ratio === null ? null : place(ratio, 0, FATIGUE_MAX),
			status: ratio === null ? null : statusOf(FATIGUE_BANDS, ratio),
			bands: stretches(FATIGUE_BANDS, 0, FATIGUE_MAX)
		}
	};
}

/** The gauge's open circle: 270 degrees, starting at the lower left, going clockwise. */
const START = 135;
const SWEEP = 270;

/** A point on the gauge circle (centre 50,50 in a 100 by 100 box) at a share of the sweep. */
export function gaugePoint(at: number, radius = 40): { x: number; y: number } {
	const angle = ((START + SWEEP * at) * Math.PI) / 180;
	const round = (n: number) => Math.round(n * 100) / 100;
	return { x: round(50 + radius * Math.cos(angle)), y: round(50 + radius * Math.sin(angle)) };
}

/** The SVG path of the gauge's arc from one share of the sweep to another. */
export function gaugeArc(from: number, to: number, radius = 40): string {
	const start = gaugePoint(from, radius);
	const end = gaugePoint(to, radius);
	const large = (to - from) * SWEEP > 180 ? 1 : 0;
	return `M ${start.x} ${start.y} A ${radius} ${radius} 0 ${large} 1 ${end.x} ${end.y}`;
}
