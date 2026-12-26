// SPDX-License-Identifier: Apache-2.0
/**
 * @file The two handles with which the rider takes a part of a route. A handle moves in steps of 100 m, so
 * the arrow keys and a finger can both set it exactly.
 */

/** One step of a handle, in metres. */
export const STEP_M = 100;
/** The two handles stay at least this many steps apart: 500 m, the shortest part to ride. */
export const LEAST_STEPS = 5;

/** The chosen part, in steps from the start. */
export type Part = Readonly<{
	/** Where it starts. */
	from: number;
	/** Where it ends. */
	to: number;
}>;

/** How many steps a route has; the last one may be shorter than 100 m. */
export const stepsOf = (lengthM: number) => Math.ceil(lengthM / STEP_M);

/** The metres from the start at a step; the last step is the end of the route itself. */
export const metresAt = (step: number, lengthM: number) => Math.min(lengthM, step * STEP_M);

/** Move one handle; it stops 500 m before the other one and never passes it. */
export function movePart(part: Part, end: 'from' | 'to', step: number): Part {
	return end === 'from'
		? { ...part, from: Math.max(0, Math.min(step, part.to - LEAST_STEPS)) }
		: { ...part, to: Math.max(step, part.from + LEAST_STEPS) };
}
