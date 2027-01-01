// SPDX-License-Identifier: Apache-2.0
/**
 * @file Turns the watts of a rowing machine into a speed. Concept2 publishes the rule its monitors use:
 * watts = 2.80 / pace³, with the pace in seconds per metre. It is a rule for the machine, not for a boat.
 */

/** The fixed number in Concept2's rule (concept2.com/training/watts-calculator, read 2027-01-01). */
const MACHINE = 2.8;

/** Metres per second on a rowing machine at these watts; null when there are no watts to turn. */
export const rowingSpeed = (watts: number): number | null =>
	Number.isFinite(watts) && watts > 0 ? Math.cbrt(watts / MACHINE) : null;
