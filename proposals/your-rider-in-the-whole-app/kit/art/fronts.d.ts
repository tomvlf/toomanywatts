// SPDX-License-Identifier: Apache-2.0
import type { ATHLETE } from './athlete.js';
import type { WaterSport } from './water.js';

/** The Athlete room for a sport on the water. */
export const FRONTS: Readonly<{
	room: (sport: WaterSport, size: Parameters<(typeof ATHLETE)['room']>[0]) => string;
}>;
