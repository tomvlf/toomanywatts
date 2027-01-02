// SPDX-License-Identifier: Apache-2.0
import type { Effort } from '$lib/shared-kernel/effort';
import type { LibraryLand } from './library.js';
import type { WaterSport } from './water-load';

/** The Library's landscapes, people and water on the water sports. */
export const WATERLIB: Readonly<{
	scene: (sport: WaterSport, effort: Effort, land: LibraryLand) => string;
	rider: (sport: WaterSport, effort: Effort, who?: 'man' | 'woman') => string;
	stand: (
		sport: WaterSport,
		effort: Effort,
		land: LibraryLand,
		x: number
	) => Readonly<{ x: number; y: number; move: string }>;
	over: (sport: WaterSport, effort: Effort, land: LibraryLand) => string;
	FLOOR: Readonly<Record<WaterSport, Readonly<Record<Effort, string>>>>;
}>;
