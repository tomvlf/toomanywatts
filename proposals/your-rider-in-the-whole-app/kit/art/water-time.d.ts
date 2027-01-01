// SPDX-License-Identifier: Apache-2.0
import type { TIME, TimeBehind } from './time.js';
import type { WaterGoal, WaterSport } from './water.js';

/** The Time machine on the water. */
export const WATERTIME: Readonly<{
	numbers: (sport: WaterSport, room: Parameters<(typeof TIME)['numbers']>[0]) => string;
	power: (sport: WaterSport, room: Parameters<(typeof TIME)['power']>[0]) => string;
	place: (name: WaterGoal, room: Parameters<(typeof TIME)['place']>[1]) => string;
	thumb: (name: WaterGoal, w: number, h: number) => string;
	RACES: Readonly<
		Record<WaterSport, readonly (readonly [WaterGoal, string, string, string])[]>
	>;
	land: Readonly<Record<WaterSport, TimeBehind>>;
}>;
