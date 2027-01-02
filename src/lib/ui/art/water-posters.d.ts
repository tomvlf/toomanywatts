// SPDX-License-Identifier: Apache-2.0
import type { HomePerson } from './home.js';
import type { WaterGoal } from './water-load';

/** The six goal posters on the water. */
export const WATERPOSTERS: Readonly<{
	draw: (goal: WaterGoal, w: number, h: number) => string;
	INK: Readonly<Record<WaterGoal, string>>;
	/** A swimmer from above, 1 or -1 for the arm that reaches. */
	above: (person: unknown, side?: number) => string;
	/** One lane of the pool page; with a person it is the lane you swim in. */
	lane: (w: number, h: number, at: number, who?: HomePerson | null) => string;
}>;
