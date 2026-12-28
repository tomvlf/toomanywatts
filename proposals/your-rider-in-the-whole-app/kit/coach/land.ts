// SPDX-License-Identifier: Apache-2.0
/**
 * @file Finds the land of a goal for the drawings: its far land, its colors and what stands on it.
 */
import { GOALS, type GoalLook } from '$lib/ui/art/goals.js';
import { POSTERS, type PosterId } from './poster';

/** The land that belongs to a poster. */
export const landOf = (art: PosterId): GoalLook => GOALS[POSTERS[art].palette];
