// SPDX-License-Identifier: Apache-2.0
import type { GoalLook, GoalSeason } from './goals.js';
import type { WaterGoal, WaterSport } from './water.js';

/** A goal that brings its own lane, person, milestones and season drawing. */
export type WaterGoalLook = GoalLook &
	Readonly<{
		sport: WaterSport;
		water: Readonly<{ wide: number; floats: boolean }>;
		you: (who?: 'man' | 'woman') => string;
		stroke: (element: HTMLElement | SVGElement, at: number) => void;
		season: (input: GoalSeason) => string;
	}>;

/** The six places of the water goals. */
export const WATERGOALS: Readonly<Record<WaterGoal, WaterGoalLook>>;
