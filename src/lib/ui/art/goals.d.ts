// SPDX-License-Identifier: Apache-2.0
/** The measured season that a goal draws as one hill. */
export type GoalSeason = Readonly<{
	w: number;
	h: number;
	layers: readonly string[];
	points: readonly (readonly [x: number, y: number])[];
	done?: number | null;
	me?: number | null;
	who?: 'man' | 'woman';
	water?: number;
	run?: boolean;
}>;

/** The land of one goal: its colors, its far land and what stands on the hills. */
export interface GoalLook {
	/** The person of this goal runs instead of rides. */
	readonly run?: boolean;
	/** The three colors of the hills: far away, halfway and close by. */
	readonly ground: readonly [far: string, half: string, near: string];
	/** The sport and lane of a goal on the water. */
	readonly sport?: 'swim' | 'row';
	readonly water?: Readonly<{ wide: number; floats: boolean }>;
	readonly full?: number;
	readonly ink?: string;
	/** The person and stroke of a goal on the water. */
	readonly you?: (who?: 'man' | 'woman') => string;
	readonly stroke?: (host: HTMLElement | SVGElement, at: number) => void;
	readonly stone?: (done: boolean) => string;
	/** A water goal draws its own season. */
	readonly season?: (input: GoalSeason) => string;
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
