// SPDX-License-Identifier: Apache-2.0
/** @file Lazily loads only the water drawings a page asks for. */
import type { FRONTS } from './fronts.js';
import type { WATER, WaterGoal, WaterSport } from './water.js';
import type { WATERGOALS } from './water-goals.js';
import type { WATERLIB } from './water-library.js';
import type { WATERPOSTERS } from './water-posters.js';
import type { WATERTIME } from './water-time.js';
import type { WATERTRAIN } from './water-train.js';

/** The water module available for each part of the app. */
export interface WaterDrawings {
	home: typeof WATER;
	posters: typeof WATERPOSTERS;
	goals: typeof WATERGOALS;
	library: typeof WATERLIB;
	athlete: typeof FRONTS;
	time: typeof WATERTIME;
	train: typeof WATERTRAIN;
}

const loaders: { [K in keyof WaterDrawings]: () => Promise<WaterDrawings[K]> } = {
	home: () => import('./water.js').then(({ WATER }) => WATER),
	posters: () => import('./water-posters.js').then(({ WATERPOSTERS }) => WATERPOSTERS),
	goals: () => import('./water-goals.js').then(({ WATERGOALS }) => WATERGOALS),
	library: () => import('./water-library.js').then(({ WATERLIB }) => WATERLIB),
	athlete: () => import('./fronts.js').then(({ FRONTS }) => FRONTS),
	time: () => import('./water-time.js').then(({ WATERTIME }) => WATERTIME),
	train: () => import('./water-train.js').then(({ WATERTRAIN }) => WATERTRAIN)
};

/** Whether a sport has water drawings. */
export const waterSport = (sport: string): sport is WaterSport =>
	sport === 'swim' || sport === 'row';

/** Reads the water sport from a home-day kind. */
export const waterKind = (kind: string): WaterSport | null =>
	kind.startsWith('swim') ? 'swim' : kind.startsWith('row') ? 'row' : null;

/** Reads the water sport from a goal drawing name. */
export const waterGoalSport = (goal: string): WaterSport | null =>
	goal === 'swim1500' || goal === 'open3' || goal === 'open5'
		? 'swim'
		: goal === 'row2000' || goal === 'head' || goal === 'rowhalf'
			? 'row'
			: null;

/** Whether a goal has a water drawing. */
export const isWaterGoal = (goal: string): goal is WaterGoal => waterGoalSport(goal) !== null;

/** Loads one drawing part for a water sport, or returns null for other sports. */
export async function waterDrawing<K extends keyof WaterDrawings>(
	sport: string,
	part: K
): Promise<WaterDrawings[K] | null> {
	if (!waterSport(sport)) return null;
	return loaders[part]();
}
