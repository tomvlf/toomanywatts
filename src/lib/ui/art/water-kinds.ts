// SPDX-License-Identifier: Apache-2.0
/** @file Tells which sports and goals are on the water. */

/** The sports on the water. */
export type WaterSport = 'swim' | 'row';
/** The goals on the water. */
export type WaterGoal = 'swim1500' | 'open3' | 'open5' | 'row2000' | 'head' | 'rowhalf';

/** Reads the water sport from a goal drawing name. */
export const waterGoalSport = (goal: string): WaterSport | null =>
	goal === 'swim1500' || goal === 'open3' || goal === 'open5'
		? 'swim'
		: goal === 'row2000' || goal === 'head' || goal === 'rowhalf'
			? 'row'
			: null;

/** Whether a goal is on the water. */
export const isWaterGoal = (goal: string): goal is WaterGoal => waterGoalSport(goal) !== null;
