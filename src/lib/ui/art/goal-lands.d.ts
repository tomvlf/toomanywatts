// SPDX-License-Identifier: Apache-2.0
import type { LandGoal } from './goal-names';

/** The land of every goal on the road. Only for the other drawings in this folder. */
export const GOALLANDS: Readonly<
	Record<LandGoal, Readonly<{ front: Readonly<{ ground: readonly string[] }> }>>
>;
/** What the painters of the cards and the seasons share. */
export const LANDPARTS: Readonly<Record<string, unknown>>;
