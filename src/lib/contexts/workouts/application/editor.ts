// SPDX-License-Identifier: Apache-2.0
import { SPORTS, type SportRegistry } from '$lib/shared-kernel/sports';
import type { StepTarget, WorkoutStep } from './dto';
import { targetKinds } from '../domain/services/targets';

/** Project the same target rules used at save time into the editor's sport and target menus. */
export function editorSports(registry: SportRegistry = SPORTS) {
	return Object.values(registry).map((sport) => ({
		id: sport.id,
		label: sport.label,
		kinds: targetKinds(sport)
	}));
}

/** Keep incomplete form text editable; only submitted steps need a numeric domain target. */
export interface DraftStep {
	minutes?: number;
	kind: StepTarget['kind'];
	from: string;
	to: string;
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

/**
 * Translate one draft to the selected target shape. NaN marks a missing or malformed
 * input for SaveWorkout's indexed validation; it must not become a persisted default.
 */
export function draftStep({ minutes, kind, from, to }: DraftStep): WorkoutStep {
	const target: StepTarget =
		kind === 'pace'
			? { kind, min: seconds(from), max: seconds(to) }
			: kind === 'hr'
				? { kind, min: integer(from), max: integer(to) }
				: { kind, watts: integer(from) };
	return { minutes: minutes ?? NaN, target };
}
