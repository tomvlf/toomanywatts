// SPDX-License-Identifier: Apache-2.0
import type { GoalLook } from './goals.js';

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
	land(
		look: GoalLook,
		season: Readonly<{
			/** The width of the picture, in pixels. */
			w: number;
			/** Its height, in pixels. */
			h: number;
			/** The three bands of ground, as paths. */
			layers: readonly string[];
			/** The road, point by point. */
			points: readonly (readonly [x: number, y: number])[];
			/** The point up to which the road is behind you; null when the season has not started. */
			done?: number | null;
			/** The point where you are; null for the start. */
			me?: number | null;
			/** Man or woman. */
			who?: 'man' | 'woman';
			/** How full the bottles are, from 0 to 1. */
			water?: number;
			/** You run instead of ride; by default as the goal says. */
			run?: boolean;
		}>
	): string;
};
