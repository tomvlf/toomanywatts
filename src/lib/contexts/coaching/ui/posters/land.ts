// SPDX-License-Identifier: Apache-2.0
/**
 * @file Finds the land of a goal for the drawings: its far land, its colors and what stands on it.
 */
import { GOALS, type GoalLook } from '$lib/ui/art/goals.js';
import { POSTERS as ART } from '$lib/ui/art/posters.js';
import { isWaterGoal, waterDrawing, waterGoalSport } from '$lib/ui/art/water-load';
import { POSTERS, type PosterId } from './poster';

/** The water lands that are already here, so a second look at a goal draws at once. */
const waters = new Map<PosterId, GoalLook>();

/** The land of a poster when it is here; null for a goal on the water until `loadLand` has read it. */
export function landOf(art: PosterId): GoalLook | null {
	const palette = POSTERS[art].palette;
	return isWaterGoal(palette) ? (waters.get(art) ?? null) : GOALS[palette];
}

/**
 * The land of a poster, loading its water drawing only when that goal has one. A drawing that cannot
 * be loaded gives the land of the gran fondo: the season still has its hill and its road.
 */
export async function loadLand(art: PosterId): Promise<GoalLook> {
	const palette = POSTERS[art].palette;
	if (!isWaterGoal(palette)) return GOALS[palette];
	const water = await waterDrawing(waterGoalSport(palette)!, 'goals').catch(() => null);
	if (!water) return GOALS.fondo;
	waters.set(art, water[palette]);
	return water[palette];
}

/** Draw one poster, with the same lazy choice as its opened landscape. */
export async function drawPoster(art: PosterId, w: number, h: number): Promise<string> {
	const palette = POSTERS[art].palette;
	if (!isWaterGoal(palette)) return ART.draw(palette, w, h);
	const sport = waterGoalSport(palette)!;
	const water = await waterDrawing(sport, 'posters');
	return water?.draw(palette, Math.round(w), Math.round(h)) ?? '';
}
