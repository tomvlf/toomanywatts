// SPDX-License-Identifier: Apache-2.0
import type { GoalLook } from './goals.js';
import type { WaterGoal, WaterSport } from './water-kinds';

/** A goal that brings its own milestones. */
export type WaterGoalLook = GoalLook &
	Readonly<{
		sport: WaterSport;
	}>;

/** The six places of the water goals. */
export const WATERGOALS: Readonly<Record<WaterGoal, WaterGoalLook>>;
