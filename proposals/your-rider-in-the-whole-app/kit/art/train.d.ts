// SPDX-License-Identifier: Apache-2.0
/** What the label shows: hills for a workout or a course, a room, outside, or another sport's world. */
export type TrainWorld =
	| 'hills'
	| 'room'
	| 'outside'
	| ((r: number, edge: number, s: number) => string);

/** The turntable around the record of the Train page. */
export const TRAIN: Readonly<{
	/** The turntable under the record, for the record's box of w by h pixels. */
	deck: (w: number, h: number) => string;
	/** The light, the label and the arm over the record; `button` is the radius of the play button. */
	arm: (room: Readonly<{ w: number; h: number; world: TrainWorld; button: number }>) => string;
}>;
