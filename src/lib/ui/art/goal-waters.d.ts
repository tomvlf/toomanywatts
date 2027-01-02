// SPDX-License-Identifier: Apache-2.0
import type { WaterGoal } from './goal-names';

/** The water of every goal for swimmers and rowers. Only for the other drawings in this folder. */
export const GOALWATERS: Readonly<
	Record<
		WaterGoal,
		Readonly<{ sport: 'swim' | 'row'; water: readonly string[]; deep?: readonly string[] }>
	>
>;
