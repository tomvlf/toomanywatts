// SPDX-License-Identifier: Apache-2.0
/**
 * @file What a workout is: a name, a sport and a list of steps. FTP, which many comments mention, is the
 * power an athlete can hold for about an hour.
 */

import type { Emphasis } from '$lib/shared-kernel/effort';
import type { ID } from '$lib/shared-kernel/types';
import type { LoadStrategy, SportId } from '$lib/shared-kernel/sports';

/** What the main part of a workout looks like, from its steps. Mirrored from formats. */
export type WorkoutShape =
	'steady' | 'long' | 'mid' | 'short' | 'burst' | 'wave' | 'ladder' | 'mixed' | 'test';

/** What one step aims at: watts, a pace range or a heart-rate range. */
export type StepTarget =
	/** A fixed power in watts. */
	| Readonly<{ kind: 'power'; watts: number }>
	/** A pace between two limits. */
	| Readonly<{ kind: 'pace'; min: number; max: number }> // seconds per kilometre
	/** A heart rate between two limits. */
	| Readonly<{ kind: 'hr'; min: number; max: number }>; // beats per minute

/** Native absolute targets and legacy threshold percentages are mutually exclusive. */
export type WorkoutStep =
	/** A step with its own target. Cadence is turns of the pedals, or steps, per minute. */
	| Readonly<{ minutes: number; target: StepTarget; percent?: never; cadence?: number }>
	/** A step as a percentage of what the athlete can hold for about an hour. */
	| Readonly<{ minutes: number; percent: number; target?: never; cadence?: number }>
	/** A swim effort in metres, as a percentage of the threshold speed, with its rest after it. */
	| Readonly<{
			metres: number;
			percent: number;
			/** The rest after this effort, in seconds. */
			restSeconds?: number;
			minutes?: never;
			target?: never;
			cadence?: never;
	  }>;

/** Authored surface specificity of a workout template. Never inferred from names, tags or steps. */
export type WorkoutSurface = 'road' | 'gravel' | 'mtb';
/** Authored terrain specificity of a workout template. Never inferred from names, tags or steps. */
export type WorkoutTerrain = 'flat' | 'rolling' | 'mountain';

/** One of the athlete's own workouts, immutable under its ID. */
export type Workout = Readonly<{
	/** The unique name of the workout. */
	id: ID;
	/** The name on screen. */
	name: string;
	/** The sport it is for. */
	sport: SportId;
	/** The steps, in order. */
	steps: readonly WorkoutStep[];
	/**
	 * Optional author classification. The catalog may supply canonical built-in metadata by ID;
	 * classification is never inferred from workout steps.
	 */
	trainingIntensity?: 'easy' | 'hard' | null;
	/**
	 * Optional authored goal-specificity metadata (GB 5.1). Only explicit authoring sets these;
	 * indoor %FTP templates keep them null and outdoor climbing specificity is never derived
	 * from them.
	 */
	surface?: WorkoutSurface | null;
	/** The kind of land it is meant for; null when not stated. */
	terrain?: WorkoutTerrain | null;
	/** Metres to climb; null when not stated. */
	elevationM?: number | null;
	/**
	 * Authored scalable duration variants of this template, in minutes, prescribed under the
	 * same stable ID. Validated as positive finite minutes; absent when the template is not
	 * scalable.
	 */
	scalableMinutes?: readonly number[] | null;
}>;
/**
 * Canonical library/interchange workout: the Structured Workout Format (SweatStack, MIT),
 * pinned to a 0.4.0 subset. The zod validator lives in lib/formats/swf.ts because the domain
 * depends only on the shared kernel; these types must stay structurally identical to it.
 */
export type SwfValue = number | Readonly<{ percent: number; of: 'ftp' | 'threshold' }>;
/** What a step can be measured in. The last one is how hard it feels, from 0 to 10. */
export type SwfQuantity = 'power' | 'speed' | 'heart_rate' | 'rpe_cr10';
/** How hard a step is. */
export type SwfIntensity =
	/** The same all the time. */
	| Readonly<{ type: 'constant'; quantity: SwfQuantity; value: SwfValue }>
	/** Anywhere between two values. */
	| Readonly<{ type: 'range'; quantity: SwfQuantity; min: SwfValue; max: SwfValue }>
	/** Slowly rising or falling from one value to another. */
	| Readonly<{ type: 'ramp'; quantity: SwfQuantity; start: SwfValue; end: SwfValue }>;
/** One part of a workout: a step, a repeated group, or a section. */
export type SwfItem =
	| Readonly<{
			/** A single step. */
			type: 'step';
			/** Whether it is an effort or a rest. */
			effort?: 'work' | 'rest';
			/** A remark for the athlete. */
			note?: string;
			/** Turns of the pedals, or steps, per minute. */
			cadence?: number;
			/** How long it is, in seconds or metres. */
			volume?: Readonly<{ type: 'constant'; quantity: 'duration' | 'distance'; value: number }>;
			/** How hard it is. */
			intensity?: SwfIntensity;
	  }>
	/** A group that is done several times. */
	| Readonly<{ type: 'repeat'; note?: string; count: number; content: readonly SwfItem[] }>
	| Readonly<{
			/** A section, such as the warm-up. */
			type: 'section';
			/** A remark for the athlete. */
			note?: string;
			/** Which section it is. */
			phase: 'warmup' | 'main' | 'cooldown';
			/** What is in it, in order. */
			content: readonly SwfItem[];
	  }>;
/** A complete workout in the exchange format. */
export type SwfWorkout = Readonly<{
	/** The version of the format. */
	version?: '0.4.0';
	/** The name of the workout. */
	title: string;
	/** What it is about. */
	description?: string;
	/** The sport. */
	sport: 'cycling' | 'running' | 'swimming' | 'rowing';
	/** The parts, in order. */
	content: readonly SwfItem[];
}>;

/** Calibrated intensity class of a library workout, computed at build time from its profile. */
export type Difficulty = 'easy' | 'moderate' | 'hard';
export type { Emphasis } from '$lib/shared-kernel/effort';
/** The library categories, in display order. */
export const LIBRARY_CATEGORIES = [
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
export type LibraryCategory = (typeof LIBRARY_CATEGORIES)[number];

/** The sums that give a swim in metres its time and load once the swimmer's threshold is known. */
export type DistanceCalibration = Readonly<{
	/** Metres divided by the share of threshold speed; over the speed it gives seconds. */
	timeNumerator: number;
	/** Metres times the squared share of threshold speed; over the speed it gives load. */
	loadNumerator: number;
	/** All rest together, in seconds. */
	restSeconds: number;
}>;

/**
 * One generated index row. Load and intensity are simulated at threshold = 100 at 1 s
 * resolution, so tssAtFtp and if hold for any athlete who follows the relative targets.
 * The naming fields (name, shape, effortSeconds, efforts, outline, copyOf) are always
 * present but null when the index predates them or the value is malformed (5.2).
 */
export type CatalogEntry = Readonly<{
	/** The unique name of the workout. */
	id: ID;
	/** The sport it is for. */
	sport: SportId;
	/** The full title. */
	title: string;
	/** Short name for the library; falls back to title when absent (5.2). */
	name: string;
	/** What its main part looks like; null when unknown. */
	shape: WorkoutShape | null;
	/** Length of one effort; the whole workout for 'steady', 0 for 'test'. */
	effortSeconds: number | null;
	/** How many efforts there are; null when unknown. */
	efforts: number | null;
	/** Every step in order, seconds and % of threshold, with repeats folded. */
	outline: string | null;
	/** Copies only: the ID of the first row with the same sport and steps (D3). */
	copyOf: string | null;
	/** The group it belongs to. */
	category: LibraryCategory;
	/** Timed work in minutes; null when the workout has only distance efforts. */
	durationMin: number | null;
	/** Distance sums that resolve duration and load with the athlete's CSS. */
	distance?: DistanceCalibration | null;
	/** An authored Coach time slot, never an estimated workout duration. */
	planningMinutes?: number;
	/** The training load for an athlete who follows it; null when unknown. */
	tssAtFtp: number | null;
	/** The average intensity, where 1 is what can be held for an hour; null when unknown. */
	if: number | null;
	/** How hard it is; null when unknown. */
	difficulty: Difficulty | null;
	/** The kind of effort it trains; null when unknown. */
	emphasis: Emphasis | null;
	/** The sport's own registry load method; a sport without load has no library rows. */
	loadMethod: Exclude<LoadStrategy, 'none'>;
	/** The time in each zone. */
	zones: readonly number[];
	/** Words to find it by. */
	tags: readonly string[];
}>;

/**
 * Coach intensity for a calibrated difficulty. Moderate (tempo) work is spaced and capped
 * like hard work, the conservative side; an uncalibrated workout stays unclassified.
 */
export const coachIntensity = (difficulty: Difficulty | null): 'easy' | 'hard' | null =>
	difficulty === null ? null : difficulty === 'easy' ? 'easy' : 'hard';

// The repository seeds by ID, never by translated name. Keep these historical identifiers
// and sport spellings stable so a new installation and an upgraded library share links.
// Only explicitly classified workouts enter Coaching's intensity-filtered catalog.
export const builtins: readonly Workout[] = [
	{
		id: 'cadence',
		name: 'Cadence ladder',
		sport: 'Ride',
		steps: [
			{ minutes: 5, percent: 50 },
			{ minutes: 5, percent: 65 },
			{ minutes: 5, percent: 75 },
			{ minutes: 5, percent: 85 },
			{ minutes: 5, percent: 95 },
			{ minutes: 5, percent: 45 }
		]
	},
	{
		id: 'endurance',
		name: 'Steady endurance',
		sport: 'Ride',
		// This authored endurance prescription is explicitly easy; the catalog never infers it from steps.
		trainingIntensity: 'easy',
		steps: [
			{ minutes: 10, percent: 50 },
			{ minutes: 40, percent: 70 },
			{ minutes: 10, percent: 45 }
		]
	},
	{
		id: 'tempo',
		name: 'Tempo repeats',
		sport: 'Run',
		steps: [
			{ minutes: 10, percent: 60 },
			{ minutes: 8, percent: 85 },
			{ minutes: 4, percent: 55 },
			{ minutes: 8, percent: 85 },
			{ minutes: 5, percent: 50 }
		]
	}
];
