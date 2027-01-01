// SPDX-License-Identifier: Apache-2.0
/**
 * @file Builds the list of the workout library. For every workout it calculates how long, how heavy and
 * what kind it is, and gives it a name. This happens while the app is built, so a phone only has to
 * read the result.
 */

import { intensityStress, powerStress, type TimedValue } from '$lib/shared-kernel/load-math';
import { err, ok, type Result } from '$lib/shared-kernel/types';
import { flattenSwf, percentOf, type FlatSwfStep, type SwfIntensity, type SwfWorkout } from './swf';
import { outlineOf, shortName, fullTitle, type WorkoutShape } from './workout-naming';

/** The categories the workout library is grouped and loaded by, in display order. */
export const INDEX_CATEGORIES = [
	'recovery',
	'endurance',
	'tempo',
	'sweetspot',
	'threshold',
	'vo2max',
	'anaerobic',
	'test'
] as const;
/** One library category. */
export type IndexCategory = (typeof INDEX_CATEGORIES)[number];
/** How hard a library workout is, from its calibration. */
export type Difficulty = 'easy' | 'moderate' | 'hard';
/** What a library workout mainly trains, from its calibration. */
export type Emphasis =
	'recovery' | 'endurance' | 'tempo' | 'sweetspot' | 'threshold' | 'vo2' | 'anaerobic' | 'test';

/** One workout as the index build reads it, before calibration. */
export type IndexSource = Readonly<{
	/** The unique name of the workout. */
	id: string;
	/** The group its source put it in. */
	category: string;
	/** The workout itself. */
	workout: SwfWorkout;
	/** Words to find it by. */
	tags?: readonly string[];
	/** An authored Coach time slot, never an estimated workout duration. */
	planningMinutes?: number;
}>;

/** The sums that give a swim in metres its time and load once the swimmer's threshold is known. */
export type DistanceCalibration = Readonly<{
	/** Metres divided by the share of threshold speed; over the speed it gives seconds. */
	timeNumerator: number;
	/** Metres times the squared share of threshold speed; over the speed it gives load. */
	loadNumerator: number;
	/** All rest together, in seconds. */
	restSeconds: number;
}>;

/** Load and intensity of one workout followed exactly at threshold = 100. Unknown stays null. */
export type Calibration = Readonly<{
	/** Timed work in minutes; null for a workout with only distance efforts. */
	durationMin: number | null;
	/** Distance sums resolved with the athlete's CSS; null for timed-only workouts. */
	distance: DistanceCalibration | null;
	/** Training load when ridden exactly as written; 100 points is one hour at threshold. */
	tssAtFtp: number | null;
	/** Average intensity as a share of threshold: 1 means as hard as you can keep up for an hour. */
	if: number | null;
	/** Seconds per zone Z1..Z7; prescribed time without a target is not counted in any zone. */
	zones: readonly number[];
	/** How hard, in one word. */
	difficulty: Difficulty | null;
	/** What it mainly trains. */
	emphasis: Emphasis | null;
}>;

/** One workout in the library list: its summary, calibration and generated names/drawings. */
export type IndexEntry = Readonly<
	{
		/** The unique name of the workout. */
		id: string;
		sport: 'ride' | 'run' | 'swim' | 'row';
		/** The complete title (D2), for every other screen. */
		title: string;
		/** The short name (D2), for the library where the effort stands beside it. Originals only. */
		name?: string;
		/** The drawing beside the name. */
		shape?: WorkoutShape;
		/** Length of one effort; the whole workout for 'steady', 0 for 'test'. */
		effortSeconds?: number;
		/** How many efforts the workout has. */
		efforts?: number;
		/** Every step in order, seconds and % of threshold, with repeats folded. */
		outline?: string;
		/** Copies only: the ID of the first row with the same sport and steps (D3). */
		copyOf?: string;
		/** The group it is listed under. */
		category: IndexCategory;
		/** Which calculation gave the load: from power for rides, from pace for runs. */
		loadMethod: 'powerTSS' | 'rTSS' | 'sTSS';
		/** Words to find it by. */
		tags: readonly string[];
		/** An authored Coach time slot, never an estimated workout duration. */
		planningMinutes?: number;
	} & Calibration
>;

/** The built library: the list of entries, and the full workouts per category. */
export type WorkoutIndex = Readonly<{
	/** The rows of the library list. */
	entries: readonly IndexEntry[];
	/** Full SWF documents grouped by category and keyed by ID, loaded only when opened. */
	chunks: Readonly<Record<IndexCategory, Readonly<Record<string, SwfWorkout>>>>;
}>;

/**
 * Sport-specific calibration. Cycling uses Coggan %FTP power zones; running uses % of
 * threshold speed with narrower bands, since equal speed ratios cost more than power ratios.
 * `zones` are the lower bounds of Z2..Z7. `bands` are emphasis floors with the seconds needed
 * at or above them, checked from the most intense down; `recoveryIf` separates recovery.
 */
const POWER_PROFILE = {
	quantity: 'power',
	loadMethod: 'powerTSS',
	zones: [55, 76, 91, 106, 121, 151],
	bands: [
		['anaerobic', 121, 120],
		['vo2', 106, 240],
		['threshold', 95, 600],
		['sweetspot', 88, 600],
		['tempo', 76, 900]
	],
	recoveryIf: 0.56,
	easyIf: 0.75,
	hardIf: 0.85,
	hardFloor: 88
} as const;
/**
 * The calibration of each sport. Rowing groups its workouts by the same shares, of its own FTP.
 * Those only sort the library: nobody set power zones for rowing, so its rows carry none.
 */
const PROFILES = {
	cycling: { sport: 'ride', ...POWER_PROFILE },
	rowing: { sport: 'row', ...POWER_PROFILE },
	running: {
		sport: 'run',
		quantity: 'speed',
		loadMethod: 'rTSS',
		zones: [78, 88, 95, 101, 107, 116],
		bands: [
			['anaerobic', 116, 120],
			['vo2', 104, 240],
			['threshold', 95, 600],
			['tempo', 88, 900]
		],
		recoveryIf: 0.72,
		easyIf: 0.82,
		hardIf: 0.9,
		hardFloor: 94
	},
	swimming: {
		sport: 'swim',
		quantity: 'speed',
		loadMethod: 'sTSS',
		zones: [],
		bands: [],
		recoveryIf: 0.72,
		easyIf: 0.82,
		hardIf: 0.9,
		hardFloor: 94
	}
} as const satisfies Record<
	SwfWorkout['sport'],
	{ bands: readonly (readonly [Emphasis, number, number])[]; [key: string]: unknown }
>;

/**
 * Hard: ten minutes at or above the sweet spot/threshold floor, five minutes in Z5 or above,
 * or a high average. Easy: low average, mostly Z1-2 and under two minutes in Z4 or above.
 */
const HARD_SECONDS = 600;
/** Seconds in zone 5 or above that make a workout hard. */
const HARD_Z5_SECONDS = 300;
/** An easy workout has fewer seconds than this in zone 4 or above. */
const EASY_Z4_SECONDS = 120;
/** Rounds to a number of decimals. */
const round = (value: number, digits: number) => Number(value.toFixed(digits));

/** Per-second target as % of threshold; free ride, RPE and absolute targets are null. */
function sampler(intensity: SwfIntensity | null, quantity: string, seconds: number) {
	if (!intensity || intensity.quantity !== quantity) return () => null;
	const [from, to] = (
		intensity.type === 'constant'
			? [intensity.value, intensity.value]
			: intensity.type === 'range'
				? [intensity.min, intensity.max]
				: [intensity.start, intensity.end]
	).map(percentOf);
	if (from === null || to === null) return () => null;
	/**
	 * What the workout mainly trains. The hardest effort that lasts long enough decides; without such
	 * an effort the average intensity separates recovery from endurance.
	 */
	if (intensity.type !== 'ramp') return () => (from + to) / 2;
	return (second: number) => from + ((to - from) * (second + 0.5)) / seconds;
}

/**
 * Detect ramp tests: at least eight minutes of small, never-falling increments from an easy
 * start to 110% of threshold or more. A warmup that jumps into an interval does not qualify.
 */
function isRampTest(values: readonly (number | null)[]) {
	let start = -1;
	for (let i = 1; i < values.length; i++) {
		const previous = values[i - 1],
			value = values[i];
		if (value === null || previous === null || value < previous || value - previous > 10)
			start = -1;
		else if (start < 0) start = i - 1;
		if (start >= 0 && value !== null && previous !== null && i - start >= 480 && value >= 110)
			return values[start]! <= 60;
	}
	return false;
}

/** What a workout trains most: the first band with enough seconds in it. */
function emphasisOf(
	values: readonly (number | null)[],
	ifValue: number | null,
	category: IndexCategory,
	title: string,
	profile: (typeof PROFILES)[keyof typeof PROFILES]
): Emphasis | null {
	if (category === 'test' || /\b(ftp|ramp|cp)[ _-]?test\b/i.test(title) || isRampTest(values))
		return 'test';
	for (const [emphasis, floor, seconds] of profile.bands)
		if (values.filter((value) => value !== null && value >= floor).length >= seconds)
			return emphasis;
	if (ifValue === null) return null;
	return ifValue < profile.recoveryIf ? 'recovery' : 'endurance';
}

/** What a swim of each category trains; swims have no zones to work it out from. */
const SWIM_EMPHASIS: Readonly<Record<IndexCategory, Emphasis>> = {
	recovery: 'recovery',
	endurance: 'endurance',
	tempo: 'tempo',
	sweetspot: 'sweetspot',
	threshold: 'threshold',
	vo2max: 'vo2',
	anaerobic: 'anaerobic',
	test: 'test'
};

/** Calibrate timed and distance swimming steps without inventing a pace for missing CSS. */
function calibrateSwim(
	workout: SwfWorkout,
	category: IndexCategory,
	flat: readonly FlatSwfStep[]
): Result<Calibration> {
	let timedSeconds = 0;
	let timedWorkSeconds = 0;
	let restSeconds = 0;
	let timeNumerator = 0;
	let loadNumerator = 0;
	let timedLoad = 0;
	let knownSeconds = 0;
	let workSeconds = 0;
	let cubicSeconds = 0;
	let hasDistance = false;
	let timedLoadKnown = true;
	for (const step of flat) {
		const seconds = step.seconds;
		const metres = step.metres;
		if (step.effort === 'rest') {
			if (seconds === null) return err('Swim rest must be measured in seconds.');
			restSeconds += seconds;
			timedSeconds += seconds;
			continue;
		}
		if (metres !== null) {
			hasDistance = true;
			if (!step.intensity || step.intensity.type === 'ramp')
				return err('Swim distance steps need a constant or range speed target.');
			const at = sampler(step.intensity, 'speed', 1);
			const percent = at(0);
			if (percent === null || percent <= 0)
				return err('Swim distance steps need a speed target relative to CSS.');
			const intensity = percent / 100;
			const referenceSeconds = metres / intensity;
			timeNumerator += referenceSeconds;
			loadNumerator += metres * intensity ** 2;
			workSeconds += referenceSeconds;
			knownSeconds += referenceSeconds;
			cubicSeconds += intensity ** 3 * referenceSeconds;
			continue;
		}
		if (seconds === null) return err('Swim step has no duration or distance.');
		timedSeconds += seconds;
		timedWorkSeconds += seconds;
		workSeconds += seconds;
		const at = sampler(step.intensity, 'speed', Math.round(seconds));
		let known = false;
		for (let second = 0; second < Math.round(seconds); second++) {
			const percent = at(second);
			if (percent === null) continue;
			const intensity = percent / 100;
			known = true;
			knownSeconds += 1;
			cubicSeconds += intensity ** 3;
			timedLoad += (intensity ** 3 * 1) / 36;
		}
		if (!known) timedLoadKnown = false;
	}
	if (!timedSeconds && !hasDistance) return err('Workout has no timed or distance steps.');
	const coverage = workSeconds > 0 ? knownSeconds / workSeconds : 0;
	const intensity =
		coverage >= 0.8 && knownSeconds > 0 ? Math.cbrt(cubicSeconds / knownSeconds) : null;
	const loadKnown = coverage >= 0.8 && knownSeconds > 0;
	const durationMin = hasDistance
		? timedWorkSeconds > 0
			? round(timedWorkSeconds / 60, 1)
			: null
		: round(timedSeconds / 60, 1);
	const tssAtFtp =
		!loadKnown || (hasDistance && timedWorkSeconds === 0)
			? null
			: timedLoadKnown
				? round(timedLoad, 1)
				: null;
	const difficulty: Difficulty | null =
		intensity === null
			? null
			: intensity < PROFILES.swimming.easyIf
				? 'easy'
				: intensity >= PROFILES.swimming.hardIf
					? 'hard'
					: 'moderate';
	return ok({
		durationMin,
		distance: hasDistance
			? {
					timeNumerator: round(timeNumerator, 6),
					loadNumerator: round(loadNumerator, 6),
					restSeconds
				}
			: null,
		tssAtFtp,
		if: intensity === null ? null : round(intensity, 3),
		zones: [],
		difficulty,
		emphasis:
			category === 'test' || /\b(critical swim|test)\b/i.test(workout.title)
				? 'test'
				: SWIM_EMPHASIS[category]
	});
}

/**
 * Simulate a workout at threshold = 100 with 1 s resolution and classify it. Distance volumes
 * cannot be timed without a pace: a swim keeps the sums to do it later, other sports fail.
 */
export function calibrate(workout: SwfWorkout, category: IndexCategory): Result<Calibration> {
	const profile = PROFILES[workout.sport];
	const flat = flattenSwf(workout);
	if (!flat.ok) return flat;
	if (workout.sport === 'swimming') return calibrateSwim(workout, category, flat.value);
	const values: (number | null)[] = [];
	for (const step of flat.value) {
		const seconds = step.seconds;
		if (seconds === null) return err('Distance steps cannot be calibrated without a pace.');
		const rounded = Math.round(seconds);
		const at = sampler(step.intensity, profile.quantity, rounded);
		for (let second = 0; second < rounded; second++) values.push(at(second));
	}
	if (!values.length) return err('Workout has no timed steps.');
	const stress =
		profile.loadMethod === 'powerTSS'
			? powerStress(
					values.map((value, i): TimedValue => ({ at: i * 1000, value })),
					100
				)
			: intensityStress(values, 100);
	const known = values.filter((value) => value !== null).length;
	const intensity =
		stress === null
			? null
			: profile.loadMethod === 'powerTSS'
				? Math.sqrt((stress * 36) / values.length)
				: Math.sqrt((stress * 36) / known);
	const zones = [0, 0, 0, 0, 0, 0, 0];
	for (const value of values)
		if (value !== null) zones[profile.zones.filter((floor) => value >= floor).length]++;
	/** Whether a text names one of the library's groups. */
	const hardSeconds = values.filter((value) => value !== null && value >= profile.hardFloor).length;
	const easyShare = known ? (zones[0] + zones[1]) / known : 0;
	const z4 = zones[3] + zones[4] + zones[5] + zones[6];
	const z5 = z4 - zones[3];
	const difficulty: Difficulty | null =
		intensity === null
			? null
			: hardSeconds >= HARD_SECONDS || z5 >= HARD_Z5_SECONDS || intensity >= profile.hardIf
				? 'hard'
				: intensity < profile.easyIf && easyShare >= 0.85 && z4 < EASY_Z4_SECONDS
					? 'easy'
					: 'moderate';
	return ok({
		durationMin: round(values.length / 60, 1),
		distance: null,
		tssAtFtp: stress === null ? null : round(stress, 1),
		if: intensity === null ? null : round(intensity, 3),
		zones: workout.sport === 'rowing' ? [] : zones,
		difficulty,
		emphasis: emphasisOf(values, intensity, category, workout.title, profile)
	});
}

/** True when the text is a known category. */
const isCategory = (value: string): value is IndexCategory =>
	(INDEX_CATEGORIES as readonly string[]).includes(value);

/**
 * Calibrate every source into a sorted, deterministic index. Duplicate IDs, unknown
 * categories and uncalibratable workouts reject the whole build so nothing ships half-indexed.
 * Copies (same sport and steps) are kept with `copyOf` pointing at the first row (D3).
 */
export function buildWorkoutIndex(sources: readonly IndexSource[]): Result<WorkoutIndex> {
	const seen = new Set<string>();
	const entries: IndexEntry[] = [];
	const chunks = Object.fromEntries(INDEX_CATEGORIES.map((category) => [category, {}])) as Record<
		IndexCategory,
		Record<string, SwfWorkout>
	>;
	// Detect copies by sport + flattened steps (D3). The first row in index order wins.
	const copyKeys = new Map<string, string>();
	for (const source of [...sources].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))) {
		if (!/^library:[a-z0-9][a-z0-9_.-]*$/.test(source.id))
			return err(`Invalid workout ID: ${source.id}`);
		if (seen.has(source.id)) return err(`Duplicate workout ID: ${source.id}`);
		if (
			source.planningMinutes !== undefined &&
			(!Number.isFinite(source.planningMinutes) || source.planningMinutes <= 0)
		)
			return err(`Invalid planning slot for ${source.id}.`);
		if (!isCategory(source.category))
			return err(`Unknown category "${source.category}" for ${source.id}`);
		seen.add(source.id);
		const calibration = calibrate(source.workout, source.category);
		if (!calibration.ok) return err(`${source.id}: ${calibration.error}`);
		const profile = PROFILES[source.workout.sport];
		const emphasis = calibration.value.emphasis;
		// Calibrate with the original title first (D4), then rename.
		const names = shortName(source.workout, emphasis);
		const title = fullTitle(names.name, profile.sport, emphasis);
		// Build the copy key from sport + flattened steps.
		const flat = flattenSwf(source.workout);
		const stepKey = flat.ok
			? `${profile.sport}:${JSON.stringify(flat.value.map((s) => [s.seconds, s.metres, s.effort, s.intensity ? JSON.stringify(s.intensity) : null]))}`
			: `${profile.sport}:${source.id}`;
		const copyOf = copyKeys.get(stepKey) ?? null;
		if (!copyOf) copyKeys.set(stepKey, source.id);
		const outline = outlineOf(source.workout);
		// Only originals get the generated names and drawings (D3).
		const naming = copyOf
			? { copyOf }
			: {
					name: names.name,
					shape: names.shape,
					effortSeconds: names.effortSeconds,
					efforts: names.efforts,
					...(outline ? { outline } : {})
				};
		const entry: IndexEntry = {
			id: source.id,
			sport: profile.sport,
			title,
			category: source.category,
			loadMethod: profile.loadMethod,
			tags: [...(source.tags ?? [])],
			...(source.planningMinutes !== undefined && {
				planningMinutes: source.planningMinutes
			}),
			...calibration.value,
			...naming
		};
		entries.push(entry);
		chunks[source.category][source.id] = source.workout;
	}
	return ok({ entries, chunks });
}
