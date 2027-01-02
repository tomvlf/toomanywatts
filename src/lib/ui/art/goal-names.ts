// SPDX-License-Identifier: Apache-2.0
/** @file The goals that have a land of their own, and how you go to each of them. */
import type { SidePose } from './sides.js';

/** The goals on the road and on the trail. */
export type LandGoal =
	| 'route'
	| 'fondo'
	| 'century'
	| 'holiday'
	| 'mountain'
	| 'half'
	| 'marathon'
	| 'trail'
	| 'fitness';
/** The goals on the water. */
export type WaterGoal = 'swim1500' | 'open3' | 'open5' | 'row2000' | 'head' | 'rowhalf';
/** Every goal by the name of its land. */
export type GoalName = LandGoal | WaterGoal;
/** A sport with a way of its own to go through a land. */
export type GoalSport = 'ride' | 'run' | 'swim' | 'row';

/** The sport of the goals that are not for the bike. */
const SPORTS: Partial<Record<GoalName, GoalSport>> = {
	half: 'run',
	marathon: 'run',
	trail: 'run',
	swim1500: 'swim',
	open3: 'swim',
	open5: 'swim',
	row2000: 'row',
	head: 'row',
	rowhalf: 'row'
};
/** The sport of a goal. */
export const goalSport = (goal: GoalName): GoalSport => SPORTS[goal] ?? 'ride';

/** What you look like on the card of a goal: out of the saddle in the mountains, sitting up on holiday. */
export function goalPose(goal: GoalName): SidePose {
	const sport = goalSport(goal);
	if (sport !== 'ride') return sport;
	if (goal === 'fondo' || goal === 'mountain') return 'climb';
	return goal === 'holiday' ? 'easy' : 'steady';
}
