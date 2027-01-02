// SPDX-License-Identifier: Apache-2.0
import type { GoalLook, GoalSeason } from './goals.js';
import type { WaterGoal, WaterSport } from './water-load';

/** A goal that brings its own lane, milestones and season drawing. */
export type WaterGoalLook = GoalLook &
	Readonly<{
		sport: WaterSport;
		water: Readonly<{ wide: number; floats: boolean }>;
		season: (input: GoalSeason) => string;
	}>;

/** The six places of the water goals. */
export const WATERGOALS: Readonly<Record<WaterGoal, WaterGoalLook>>;
