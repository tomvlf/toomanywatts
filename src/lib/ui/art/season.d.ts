// SPDX-License-Identifier: Apache-2.0
import type { GoalLook, GoalSeason } from './goals.js';

/** The season as one hill in the land of its goal. */
export const SEASON: {
	/** The sky and the far land; draw it once for each size. */
	back(
		look: GoalLook,
		size: Readonly<{
			/** The width of the picture, in pixels. */
			w: number;
			/** Its height, in pixels. */
			h: number;
			/** Where full height is, from the top. */
			high: number;
			/** Where the words above the picture end, from the top. */
			title?: number;
		}>
	): string;
	/** The hill, its road, the finish and you; draw it again when the season changes. */
	land(look: GoalLook, season: GoalSeason): string;
};
