// SPDX-License-Identifier: Apache-2.0
/**
 * @file Turns what the athlete types in the workout editor into steps the app can store.
 */

import { SPORTS, type SportId, type SportRegistry } from '$lib/shared-kernel/sports';
import type { StepTarget, WorkoutStep } from './dto';
import { sampleWorkoutProfile } from '../domain/services/profile';
import { targetKinds } from '../domain/services/targets';
import { drawingOf, type WorkoutDrawing } from './queries/profile-blocks';

/** Project the same target rules used at save time into the editor's sport and target menus. */
export function editorSports(registry: SportRegistry = SPORTS) {
	return Object.values(registry).map((sport) => ({
		id: sport.id,
		label: sport.label,
		kinds: targetKinds(sport),
		paceMetres: sport.paceMetres ?? 1000,
		distance: sport.id === 'swim'
	}));
}

/** Keep incomplete form text editable; only submitted steps need a numeric domain target. */
export interface DraftStep {
	/** How long the step takes, in minutes. */
	minutes?: number;
	/** What the step aims at: power, pace or heart rate. */
	kind: StepTarget['kind'];
	/** The typed value, or the lower end of a range. */
	from: string;
	/** The typed upper end of a range. */
	to: string;
	distance?: boolean;
	metres?: number;
	percent?: number;
	restSeconds?: number;
}

/** Parse pace as m:ss per km. Invalid text must reach validation, not roll over into more minutes. */
function seconds(value: string) {
	const parts = /^(\d+):([0-5]\d)$/.exec(value);
	return parts ? Number(parts[1]) * 60 + Number(parts[2]) : NaN;
}

/** Reject empty strings and partial numbers instead of coercing them into device targets. */
function integer(value: string) {
	return /^\d+$/.test(value) ? Number(value) : NaN;
}

/** The longest step, in minutes: a whole day. A longer one is a typing mistake that would only slow the picture. */
export const MAX_STEP_MINUTES = 24 * 60;

/**
 * Translate one draft to the selected target shape. NaN marks a missing or malformed
 * input for SaveWorkout's indexed validation; it must not become a persisted default.
 */
export function draftStep(
	{ minutes, kind, from, to, distance, metres, percent, restSeconds }: DraftStep,
	paceMetres = 1000
): WorkoutStep {
	if (distance)
		return {
			metres: metres ?? NaN,
			percent: percent ?? NaN,
			...(restSeconds !== undefined && { restSeconds })
		};
	const target: StepTarget =
		kind === 'pace'
			? {
					kind,
					min: (seconds(from) * 1000) / paceMetres,
					max: (seconds(to) * 1000) / paceMetres
				}
			: kind === 'hr'
				? { kind, min: integer(from), max: integer(to) }
				: { kind, watts: integer(from) };
	// Too long is not complete: it is neither drawn nor saved.
	return { minutes: minutes && minutes <= MAX_STEP_MINUTES ? minutes : NaN, target };
}

/**
 * The draft as it can be drawn now. A step appears once its minutes and target are complete;
 * until then it is left out, never guessed.
 */
export function draftDrawing(
	sportId: SportId,
	drafts: readonly DraftStep[],
	ftp: number | null,
	paceSeconds: number | null = null,
	registry: SportRegistry = SPORTS
): WorkoutDrawing {
	const sport = registry[sportId];
	/** Works out what these steps look like for this athlete. */
	const sample = (steps: readonly WorkoutStep[]) =>
		sampleWorkoutProfile({ id: 'draft', name: 'Draft', sport: sportId, steps }, sport, {
			ftp,
			paceSeconds
		});
	const ready = drafts
		.map((step) => draftStep(step, sport.paceMetres))
		.filter((step) => sample([step]).ok);
	const profile = sample(ready);
	return profile.ok ? drawingOf(profile.value, ftp) : { blocks: [], ofThreshold: false };
}
