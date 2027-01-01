// SPDX-License-Identifier: Apache-2.0
import type { WaterGoal } from './water.js';

/** The six goal posters on the water. */
export const WATERPOSTERS: Readonly<{
	draw: (goal: WaterGoal, w: number, h: number) => string;
	INK: Readonly<Record<WaterGoal, string>>;
	above: (person: unknown, side?: number) => string;
}>;
