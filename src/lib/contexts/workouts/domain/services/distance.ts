// SPDX-License-Identifier: Apache-2.0
/** @file Time, load and names for swimming workouts written in metres. */
import type { SportId } from '$lib/shared-kernel/sports';
import type { Result } from '$lib/shared-kernel/types';
import type { CatalogEntry, Workout, WorkoutStep } from '../model';

/** A workout step prescribed as a distance at a share of CSS. */
export type DistanceWorkoutStep = Extract<WorkoutStep, { metres: number }>;
/** Estimated minutes and load, either of which stays null when unknown. */
export type WorkoutMetrics = Readonly<{ minutes: number | null; tss: number | null }>;
/** Reads the swimmer's current threshold pace in stored seconds per kilometre. */
export type PaceSecondsReader = () => Promise<Result<number | null>>;

/** Whether a step is prescribed in metres. */
export const isDistanceStep = (step: WorkoutStep): step is DistanceWorkoutStep =>
	'metres' in step;

/** Converts a distance and intensity to seconds using the current CSS. */
export function distanceStepSeconds(
	step: DistanceWorkoutStep,
	paceSeconds: number | null | undefined
): number | null {
	if (!paceSeconds || !Number.isFinite(paceSeconds) || paceSeconds <= 0) return null;
	if (
		!Number.isFinite(step.metres) ||
		step.metres <= 0 ||
		!Number.isFinite(step.percent) ||
		step.percent <= 0
	)
		return null;
	return (step.metres * paceSeconds * 100) / (1000 * step.percent);
}

/** Adds timed and distance steps without inventing missing time or load. */
export function workoutMetrics(
	workout: Pick<Workout, 'sport' | 'steps'>,
	paceSeconds?: number | null
): WorkoutMetrics {
	let minutes = 0;
	let tss = 0;
	let loadKnown = true;
	const speed = paceSeconds && paceSeconds > 0 ? 1000 / paceSeconds : null;
	for (const step of workout.steps) {
		if (isDistanceStep(step)) {
			const seconds = distanceStepSeconds(step, paceSeconds);
			if (seconds === null || speed === null || !swimSport(workout.sport))
				return { minutes: null, tss: null };
			minutes += seconds / 60 + (step.restSeconds ?? 0) / 60;
			tss += ((step.percent / 100) ** 2 * step.metres) / speed / 36;
			continue;
		}
		if (!Number.isFinite(step.minutes) || step.minutes <= 0) return { minutes: null, tss: null };
		minutes += step.minutes;
		if (!swimSport(workout.sport)) {
			loadKnown = false;
			continue;
		}
		if (step.percent !== undefined) {
			tss += ((step.percent / 100) ** 3 * step.minutes * 60) / 36;
		} else if (step.target?.kind === 'pace' && speed !== null) {
			const pace = (step.target.min + step.target.max) / 2;
			tss += ((paceSeconds! / pace) ** 3 * step.minutes * 60) / 36;
		} else loadKnown = false;
	}
	return { minutes, tss: loadKnown ? tss : null };
}

/** Calibrates the index's stored distance sums for one swimmer. */
export function catalogMetrics(
	entry: Pick<CatalogEntry, 'durationMin' | 'tssAtFtp' | 'distance'>,
	paceSeconds?: number | null
): WorkoutMetrics {
	if (!entry.distance) return { minutes: entry.durationMin, tss: entry.tssAtFtp };
	if (!paceSeconds || !Number.isFinite(paceSeconds) || paceSeconds <= 0)
		return { minutes: null, tss: null };
	const speed = 1000 / paceSeconds;
	const minutes =
		(entry.durationMin ?? 0) +
		(entry.distance.timeNumerator / speed + entry.distance.restSeconds) / 60;
	const distanceTss = entry.distance.loadNumerator / speed / 36;
	const tss =
		entry.durationMin === null
			? distanceTss
			: entry.tssAtFtp === null
				? null
				: entry.tssAtFtp + distanceTss;
	return { minutes, tss };
}

/** Names a repeated distance such as 10 × 100 m when the steps agree. */
export function distanceWorkoutName(steps: readonly WorkoutStep[]): string | null {
	const distances = steps.filter(isDistanceStep);
	if (!distances.length || distances.some((step) => step.metres <= 0)) return null;
	if (distances.length === 1) return `${distances[0].metres} m`;
	const first = distances[0];
	return distances.every((step) => step.metres === first.metres && step.percent === first.percent)
		? `${distances.length} × ${first.metres} m`
		: null;
}

/** Accepts the sport IDs and legacy labels used for swimming. */
export function swimSport(sport: SportId): boolean {
	return sport === 'swim' || sport === 'Swim' || sport === 'Swimming';
}
