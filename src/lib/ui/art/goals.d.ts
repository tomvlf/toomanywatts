// SPDX-License-Identifier: Apache-2.0
/** The land of one goal: its colors, its far land and what stands on the hills. */
export interface GoalLook {
	/** The person of this goal runs instead of rides. */
	readonly run?: boolean;
	/** The three colors of the hills: far away, halfway and close by. */
	readonly ground: readonly [far: string, half: string, near: string];
	/** The sport of a goal on the water. */
	readonly sport?: 'swim' | 'row';
	/** The numbered buoy of a week. */
	readonly stone?: (done: boolean) => string;
}
/** The nine places, by the same names as the posters of the goals. */
export const GOALS: Readonly<
	Record<
		| 'fondo'
		| 'century'
		| 'holiday'
		| 'mountain'
		| 'half'
		| 'marathon'
		| 'trail'
		| 'route'
		| 'fitness',
		GoalLook
	>
>;
