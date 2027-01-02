// SPDX-License-Identifier: Apache-2.0
import type { HomePerson } from './home.js';
import type { WaterGoal } from './water-load';

/** The six goal posters on the water. */
export const WATERPOSTERS: Readonly<{
	draw: (goal: WaterGoal, w: number, h: number) => string;
	/** One lane of the pool page; with a person it is the lane you swim in. */
	lane: (w: number, h: number, at: number, who?: HomePerson | null) => string;
}>;
