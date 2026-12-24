// SPDX-License-Identifier: Apache-2.0
import type { ID } from '$lib/shared-kernel/types';
import type { LoadStrategy, SportId } from '$lib/shared-kernel/sports';

/** What the main part of a workout looks like, from its steps. Mirrored from formats. */
export type WorkoutShape =
	| 'steady'
	| 'long'
	| 'mid'
	| 'short'
	| 'burst'
	| 'wave'
	| 'ladder'
	| 'mixed'
	| 'test';

/** What one step aims at: watts, a pace range or a heart-rate range. */
export type StepTarget =
	| Readonly<{ kind: 'power'; watts: number }>
	| Readonly<{ kind: 'pace'; min: number; max: number }> // seconds per kilometre
	| Readonly<{ kind: 'hr'; min: number; max: number }>; // beats per minute

/** Native absolute targets and legacy threshold percentages are mutually exclusive. */
export type WorkoutStep =
	| Readonly<{ minutes: number; target: StepTarget; percent?: never; cadence?: number }>
	| Readonly<{ minutes: number; percent: number; target?: never; cadence?: number }>;

/** Authored surface specificity of a workout template. Never inferred from names, tags or steps. */
export type WorkoutSurface = 'road' | 'gravel' | 'mtb';
/** Authored terrain specificity of a workout template. Never inferred from names, tags or steps. */
export type WorkoutTerrain = 'flat' | 'rolling' | 'mountain';

/** One of the athlete's own workouts, immutable under its ID. */
export type Workout = Readonly<{
	id: ID;
	name: string;
	sport: SportId;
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
	terrain?: WorkoutTerrain | null;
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
export type SwfQuantity = 'power' | 'speed' | 'heart_rate' | 'rpe_cr10';
export type SwfIntensity =
	| Readonly<{ type: 'constant'; quantity: SwfQuantity; value: SwfValue }>
	| Readonly<{ type: 'range'; quantity: SwfQuantity; min: SwfValue; max: SwfValue }>
	| Readonly<{ type: 'ramp'; quantity: SwfQuantity; start: SwfValue; end: SwfValue }>;
export type SwfItem =
	| Readonly<{
			type: 'step';
			effort?: 'work' | 'rest';
			note?: string;
			cadence?: number;
			volume?: Readonly<{ type: 'constant'; quantity: 'duration' | 'distance'; value: number }>;
			intensity?: SwfIntensity;
	  }>
	| Readonly<{ type: 'repeat'; note?: string; count: number; content: readonly SwfItem[] }>
	| Readonly<{
			type: 'section';
			note?: string;
			phase: 'warmup' | 'main' | 'cooldown';
			content: readonly SwfItem[];
	  }>;
export type SwfWorkout = Readonly<{
	version?: '0.4.0';
	title: string;
	description?: string;
	sport: 'cycling' | 'running';
	content: readonly SwfItem[];
}>;

/** Calibrated intensity class of a library workout, computed at build time from its profile. */
export type Difficulty = 'easy' | 'moderate' | 'hard';
/** What a library workout mainly trains. */
export type Emphasis =
	'recovery' | 'endurance' | 'tempo' | 'sweetspot' | 'threshold' | 'vo2' | 'anaerobic' | 'test';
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

/**
 * One generated index row. Load and intensity are simulated at threshold = 100 at 1 s
 * resolution, so tssAtFtp and if hold for any athlete who follows the relative targets.
 * The naming fields (name, shape, effortSeconds, efforts, outline, copyOf) are always
 * present but null when the index predates them or the value is malformed (5.2).
 */
export type CatalogEntry = Readonly<{
	id: ID;
	sport: SportId;
	title: string;
	/** Short name for the library; falls back to title when absent (5.2). */
	name: string;
	shape: WorkoutShape | null;
	/** Length of one effort; the whole workout for 'steady', 0 for 'test'. */
	effortSeconds: number | null;
	efforts: number | null;
	/** Every step in order, seconds and % of threshold, with repeats folded. */
	outline: string | null;
	/** Copies only: the ID of the first row with the same sport and steps (D3). */
	copyOf: string | null;
	category: LibraryCategory;
	durationMin: number;
	tssAtFtp: number | null;
	if: number | null;
	difficulty: Difficulty | null;
	emphasis: Emphasis | null;
	/** The sport's own registry load method; a sport without load has no library rows. */
	loadMethod: Exclude<LoadStrategy, 'none'>;
	zones: readonly number[];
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
