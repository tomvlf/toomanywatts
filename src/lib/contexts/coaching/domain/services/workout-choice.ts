// SPDX-License-Identifier: Apache-2.0
/**
 * @file Picks one workout when several fit, so a plan does not repeat the same one.
 */

import type { Phase, TrainingEmphasis, WorkoutReference } from '../model';

/** Make equal workout choices reproducible regardless of catalog order or browser locale. */
export const compareId = (a: WorkoutReference, b: WorkoutReference): number =>
	a.id < b.id ? -1 : a.id > b.id ? 1 : 0;

/** What a workout can train, from easiest to hardest, with tests last. */
export const EMPHASES: readonly TrainingEmphasis[] = [
	'recovery',
	'endurance',
	'tempo',
	'sweetspot',
	'threshold',
	'vo2',
	'anaerobic',
	'test'
];
/** Ordered emphasis groups per phase; earlier groups are preferred, unlisted emphasis last. */
const PHASE_EMPHASIS: Record<Phase, readonly (readonly TrainingEmphasis[])[]> = {
	base: [['endurance'], ['recovery'], ['tempo'], ['sweetspot']],
	build: [['endurance'], ['sweetspot', 'threshold'], ['vo2', 'tempo'], ['recovery']],
	peak: [['endurance'], ['vo2', 'threshold'], ['anaerobic'], ['recovery']],
	taper: [
		['recovery', 'endurance'],
		['vo2', 'threshold']
	],
	recovery: [['recovery'], ['endurance']]
};
/** How well a workout's emphasis suits a phase; lower is better. */
export function emphasisRank(phase: Phase, emphasis: TrainingEmphasis) {
	const groups = PHASE_EMPHASIS[phase];
	const index = groups.findIndex((group) => group.includes(emphasis));
	return index === -1 ? groups.length : index;
}

/** Picks among the workouts that fit, remembering what the plan already used. */
export class WorkoutChoice {
	// Stable variety bookkeeping across the whole plan; ordering stays deterministic.
	private readonly uses = new Map<string, number>();
	private readonly emphasisOf: ReadonlyMap<string, TrainingEmphasis | null>;
	private lastHardEmphasis: TrainingEmphasis | null = null;

	constructor(workouts: readonly WorkoutReference[]) {
		this.emphasisOf = new Map(workouts.map((workout) => [workout.id, workout.emphasis ?? null]));
	}

	/** Count one scheduled workout towards variety. */
	used(id: string): void {
		this.uses.set(id, (this.uses.get(id) ?? 0) + 1);
	}

	/** The next hard session prefers another emphasis than this workout's. */
	usedHard(id: string): void {
		this.lastHardEmphasis = this.emphasisOf.get(id) ?? null;
	}

	/**
	 * Prefer permitted intensity, then duration, then the stable workout ID. Calibrated rows
	 * within 85% of the longest fitting option of their intensity count as an equal fit, so
	 * phase emphasis and variety decide; uncalibrated rows keep longest-first. With
	 * `longestFirst` — the day the athlete said can be the longest — the most minutes decide
	 * before intensity, and an easy workout wins a length tie, as a long day is endurance work.
	 */
	best(
		candidates: readonly WorkoutReference[],
		phase: Phase,
		longestFirst = false
	): WorkoutReference | undefined {
		/** The longest workout available at this intensity, in minutes. */
		const longest = (intensity: WorkoutReference['intensity']) =>
			Math.max(
				0,
				...candidates.filter((item) => item.intensity === intensity).map((item) => item.minutes)
			);
		const fit = { easy: longest('easy'), hard: longest('hard') };
		/** Treats workouts that are about long enough as equally long, so other reasons decide. */
		const bucket = (workout: WorkoutReference) =>
			workout.emphasis && workout.minutes >= fit[workout.intensity] * 0.85
				? fit[workout.intensity]
				: workout.minutes;
		/** How well the kind of workout suits this part of the plan; lower is better. */
		const rank = (workout: WorkoutReference) =>
			workout.emphasis ? emphasisRank(phase, workout.emphasis) : 0;
		/** 1 when it would be the same kind of hard workout as last time, else 0. */
		const repeatsHard = (workout: WorkoutReference) =>
			Number(
				workout.intensity === 'hard' &&
					!!workout.emphasis &&
					workout.emphasis === this.lastHardEmphasis
			);
		/** What the day asks to see first: the next hard session, or the longest ride. */
		const preference = longestFirst
			? (a: WorkoutReference, b: WorkoutReference) =>
					b.minutes - a.minutes || Number(a.intensity === 'hard') - Number(b.intensity === 'hard')
			: (a: WorkoutReference, b: WorkoutReference) =>
					Number(b.intensity === 'hard') - Number(a.intensity === 'hard') ||
					bucket(b) - bucket(a);
		return [...candidates].sort(
			(a, b) =>
				preference(a, b) ||
				rank(a) - rank(b) ||
				repeatsHard(a) - repeatsHard(b) ||
				(this.uses.get(a.id) ?? 0) - (this.uses.get(b.id) ?? 0) ||
				b.minutes - a.minutes ||
				compareId(a, b)
		)[0];
	}
}
