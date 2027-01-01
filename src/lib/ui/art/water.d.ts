// SPDX-License-Identifier: Apache-2.0
import { HOME, type HomeKind } from './home.js';

/** The sports with their own water drawings. */
export type WaterSport = 'swim' | 'row';
/** The goals with their own water drawings. */
export type WaterGoal = 'swim1500' | 'open3' | 'open5' | 'row2000' | 'head' | 'rowhalf';

/** Home and the small days of the week on the water; other days fall back to HOME. */
export const WATER: Readonly<{
	picture: (typeof HOME)['picture'];
	tile: (typeof HOME)['tile'];
	isWater: (kind: HomeKind) => boolean;
	DAYS: Readonly<Record<string, unknown>>;
	ICONS: Readonly<Record<WaterSport, string>>;
}>;
