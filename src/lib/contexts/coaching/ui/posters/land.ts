// SPDX-License-Identifier: Apache-2.0
/**
 * @file Finds the land of a goal for the drawings: its far land, its colors and what stands on it.
 */
import { GOALS, type GoalLook } from '$lib/ui/art/goals.js';
import { POSTERS as ART } from '$lib/ui/art/posters.js';
import { isWaterGoal, waterDrawing, waterGoalSport } from '$lib/ui/art/water-load';
import { POSTERS, type PosterId } from './poster';

/** The land that belongs to a poster, without loading a water module. */
export const landOf = (art: PosterId): GoalLook => {
	const palette = POSTERS[art].palette;
	return isWaterGoal(palette) ? GOALS.fondo : GOALS[palette];
};

/** The land of a poster, loading its water drawing only when that goal has one. */
export async function loadLand(art: PosterId): Promise<GoalLook> {
	const palette = POSTERS[art].palette;
	if (!isWaterGoal(palette)) return GOALS[palette];
	const sport = waterGoalSport(palette)!;
	const water = await waterDrawing(sport, 'goals');
	return water?.[palette] ?? GOALS.fondo;
}

/** Draw one poster, with the same lazy choice as its opened landscape. */
export async function drawPoster(art: PosterId, w: number, h: number): Promise<string> {
	const palette = POSTERS[art].palette;
	if (!isWaterGoal(palette)) return ART.draw(palette, w, h);
	const sport = waterGoalSport(palette)!;
	const water = await waterDrawing(sport, 'posters');
	return water?.draw(palette, Math.round(w), Math.round(h)) ?? '';
}
