// SPDX-License-Identifier: Apache-2.0
/**
 * @file What pages and other parts of the app may know about workouts.
 */

import {
	getSport,
	SPORTS,
	type LoadStrategy,
	type SportRegistry,
	type SportId
} from '$lib/shared-kernel/sports';
import { EFFORT_NAMES } from '$lib/shared-kernel/effort';
import { getLocale, type Locale } from '$lib/shared-kernel/locale';
import { formatNumber } from '$lib/shared-kernel/format';
import { formatPace } from '$lib/shared-kernel/units';
import type { ID } from '$lib/shared-kernel/types';
import type {
	Difficulty,
	Emphasis,
	Workout,
	WorkoutStep,
	WorkoutSurface,
	WorkoutTerrain,
	WorkoutShape
} from '../domain/model';
import { validateStep } from '../domain/services/targets';
import { isDistanceStep, workoutMetrics } from '../domain/services/distance';
export type {
	Workout,
	WorkoutStep,
	StepTarget,
	Difficulty,
	Emphasis,
	LibraryCategory,
	WorkoutSurface,
	WorkoutTerrain,
	WorkoutShape
} from '../domain/model';
import type { Feel } from '../domain/services/picks';
export {
	pickWorkouts,
	popularWorkouts,
	lengthCounts,
	sliderMinutes,
	type Feel
} from '../domain/services/picks';
export { searchLibrary, withoutTerm } from '../domain/services/search';
export { outlineBlocks, outlineOfSteps } from '../domain/services/outline';

/** The four efforts of the library page, easiest first. */
export const FEELS: readonly Readonly<{ id: Feel; label: string }>[] = (
	['easy', 'medium', 'hard', 'all-out'] as const
).map((id) => ({ id, label: EFFORT_NAMES[id] }));

/**
 * What another page asks the library to open on. It travels as page state, never in the URL:
 * a planned effort and length are training data.
 */
export type LibraryPreset = Readonly<{ sport: SportId; feel: Feel; minutes: number }>;

/** A workout with what the list shows: minutes, sport and targets. */
export type WorkoutDto = Workout & {
	/** How long it takes, in minutes. */
	readonly minutes: number | null;
	/** The sport's name on screen. */
	readonly sportLabel: string;
	/** The target of each step, in words. */
	readonly targets: readonly string[];
};

/**
 * Safe catalog facts for Coaching and the library list; steps stay private. Library rows carry
 * load calibrated at threshold = 100, valid for any athlete because targets are relative.
 * Local rows have no calibrated load, so their estimate, method and classification stay null.
 * Specificity metadata is only ever authored (GB 5.1); library rows keep it null because
 * outdoor specificity is never inferred from indoor %FTP templates.
 */
export type WorkoutCatalogItemDto = Readonly<{
	/** The unique name of the workout. */
	id: Workout['id'];
	/** The sport it is for. */
	sport: Workout['sport'];
	/** The name on screen. */
	title: string;
	/** How long it takes, in minutes; null when CSS is needed and unknown. */
	minutes: number | null;
	/** An authored Coach time slot, never an estimated workout duration. */
	planningMinutes?: number;
	/** Whether the coach treats it as easy or hard; null when unknown. */
	trainingIntensity: 'easy' | 'hard' | null;
	/** The training load it should give; null when unknown. */
	estimatedTss: number | null;
	/** Intensity factor at threshold; null for uncalibrated local workouts. */
	if?: number | null;
	/** How the load was worked out; null when there is none. */
	loadMethod: Exclude<LoadStrategy, 'none'> | null;
	/** How hard it is; null when unknown. */
	difficulty: Difficulty | null;
	/** The kind of effort it trains; null when unknown. */
	emphasis: Emphasis | null;
	/** Made on this device, or from the library that comes with the app. */
	source: 'local' | 'library';
	/** Authored goal-specificity metadata; null when the template does not establish it. */
	surface: WorkoutSurface | null;
	/** The kind of land it is meant for; null when not stated. */
	terrain: WorkoutTerrain | null;
	/** Metres to climb; null when not stated. */
	elevationM: number | null;
	/** Authored scalable duration variants under the same stable ID; null when not scalable. */
	scalableMinutes: readonly number[] | null;
	/** The workout this library row repeats step by step; absent when it is the original. */
	copyOf?: Workout['id'];
}>;

/** Catalog plus whether the generated library could be read, so a local-only list is labelled. */
export type WorkoutCatalogDto = Readonly<{
	/** The workouts. */
	items: readonly WorkoutCatalogItemDto[];
	/** Whether the library could be read, and if not why. */
	library: Readonly<{ available: true }> | Readonly<{ available: false; error: string }>;
}>;

/**
 * One step of a workout export: its minutes and optional cadence, plus the target exactly as
 * authored — a percentage of threshold, a power in watts, a pace range in seconds per kilometre,
 * or a heart-rate range in beats per minute. Nothing is converted or inferred.
 */
export type ExportStep =
	| Readonly<{ minutes: number; cadence?: number; kind: 'percent'; percent: number }>
	| Readonly<{ minutes: number; cadence?: number; kind: 'power'; watts: number }>
	| Readonly<{ minutes: number; cadence?: number; kind: 'pace'; min: number; max: number }>
	| Readonly<{ minutes: number; cadence?: number; kind: 'hr'; min: number; max: number }>
	| Readonly<{
			metres: number;
			restSeconds?: number;
			minutes?: never;
			cadence?: never;
			kind: 'percent';
			percent: number;
	  }>;

/**
 * A workout with its steps, for export to another context (the Intervals.icu plan sync).
 * This is the one projection that intentionally exposes steps — the catalog DTOs above expose
 * IDs, never steps. Structurally identical to the integrations-side export DTO; the consuming
 * context's ACL adapter maps between them.
 */
export type WorkoutExportDto = Readonly<{
	/** The unique name of the workout. */
	id: ID;
	/** The name on screen. */
	name: string;
	/** The sport it is for. */
	sport: SportId;
	/** The steps, in order, with targets as authored. */
	steps: readonly ExportStep[];
}>;

/** One workout as the library page shows it. */
export type LibraryWorkoutDto = Readonly<{
	/** The unique name of the workout. */
	id: ID;
	/** The sport it is for. */
	sport: SportId;
	/** The name on screen. */
	name: string;
	/** Whole minutes; null when the athlete's CSS is unknown. */
	minutes: number | null;
	/** Whole load points; null shows as `--`. */
	load: number | null;
	/** The kind of effort it trains; null when unknown. */
	emphasis: Emphasis | null;
	/** What its main part looks like; null when unknown. */
	shape: WorkoutShape | null;
	/** The length of one effort in seconds; null when unknown. */
	effortSeconds: number | null;
	/** How many efforts there are; null when unknown. */
	efforts: number | null;
	/** All steps as one short text, to draw the picture from; null when there is none. */
	outline: string | null;
	/** Place in the index, the last tie-breaker. */
	order: number;
	/** library; own: made in the editor; basic: the three built-ins. */
	source: 'library' | 'own' | 'basic';
	/** Whether this is a local workout (for search matching). */
	own: boolean;
}>;

/** Everything the library page needs. */
export type LibraryDto = Readonly<{
	/** Without copies. Empty when the library cannot be read. */
	workouts: readonly LibraryWorkoutDto[];
	/** This device's workouts: own first, then basic. */
	local: readonly LibraryWorkoutDto[];
	/** Copy ID to original ID, so a planned or saved copy still finds its row. */
	copies: ReadonlyMap<ID, ID>;
	/** Whether the library could be read, and if not why. */
	library: Readonly<{ available: true }> | Readonly<{ available: false; error: string }>;
}>;

/** How a relative target is written. */
type TargetWords = Readonly<{
	/** A swim step by its distance and share of CSS. */
	swim: (metres: number, percent: number) => string;
	/** The rest after a swim step. */
	rest: (seconds: number) => string;
	/** A share of threshold power. */
	power: (percent: number) => string;
	/** A share of threshold speed. */
	speed: (percent: number) => string;
}>;
/** The relative targets in every language. */
const TARGET_WORDS: Record<Locale, TargetWords> = {
	en: {
		swim: (metres, percent) => `${metres} m at ${percent}% CSS`,
		rest: (seconds) => ` + ${seconds}s rest`,
		power: (percent) => `${percent}% of threshold power`,
		speed: (percent) => `${percent}% of threshold speed`
	},
	fr: {
		swim: (metres, percent) => `${metres} m à ${formatNumber(percent)} % de la CSS`,
		rest: (seconds) => ` + ${seconds} s de repos`,
		power: (percent) => `${formatNumber(percent, 1)} % de la puissance seuil`,
		speed: (percent) => `${formatNumber(percent, 1)} % de la vitesse seuil`
	},
	nl: {
		swim: (metres, percent) => `${metres} m op ${formatNumber(percent)}% van CSS`,
		rest: (seconds) => ` + ${seconds} s rust`,
		power: (percent) => `${formatNumber(percent, 1)}% van drempelvermogen`,
		speed: (percent) => `${formatNumber(percent, 1)}% van drempelsnelheid`
	}
};

/**
 * Give the library, detail page and save response the same duration and target labels.
 * Keep original sport IDs and intervals intact so displaying legacy records is not a migration.
 */
export function describeWorkout(
	workout: Workout,
	registry: SportRegistry = SPORTS,
	paceSeconds?: number | null
): WorkoutDto {
	const sport = getSport(workout.sport, registry);
	const words = TARGET_WORDS[getLocale()];
	/** Preserve relative targets without guessing a threshold. Uninterpretable steps stay visible. */
	function label(step: WorkoutStep) {
		if (!sport.ok) return '--';
		if (isDistanceStep(step))
			return `${words.swim(step.metres, step.percent)}${step.restSeconds ? words.rest(step.restSeconds) : ''}`;
		if (step.percent !== undefined && !step.target && Number.isFinite(step.percent))
			// Ramps expand to fractions like 51.5625%; the label rounds to 0.1%, the step stays exact.
			return words[sport.value.unit === 'watts' ? 'power' : 'speed'](
				Math.round(step.percent * 10) / 10
			);
		if (!step.target || !validateStep(step, sport.value).ok) return '--';
		const { target } = step;
		switch (target.kind) {
			case 'power':
				return `${target.watts} W`;
			case 'pace':
				return `${formatPace(target.min, sport.value.paceMetres ?? 1000).split(' ')[0]}–${formatPace(target.max, sport.value.paceMetres ?? 1000)}`;
			case 'hr':
				return `${target.min}–${target.max} bpm`;
		}
	}
	return {
		...workout,
		minutes: workoutMetrics(workout, paceSeconds).minutes,
		sportLabel: sport.ok ? sport.value.label : workout.sport,
		targets: workout.steps.map(label)
	};
}
