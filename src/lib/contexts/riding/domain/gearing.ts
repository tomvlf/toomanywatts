// SPDX-License-Identifier: Apache-2.0
/**
 * @file The table of virtual gears.
 */

import { err, ok, type Result } from '$lib/shared-kernel/types';

/*
 * Virtual gears: TMW's own table of 24 ratios (chainring teeth over sprocket teeth), spaced
 * geometrically from 0.75 to 4.8 so each shift changes the effort by the same share. Not a
 * copy of any brand's table. A gear is its index in the table, 0 is the easiest.
 */

/** How many gears there are. */
export const GEAR_COUNT = 24;
/** The lightest gear: turns of the wheel for one turn of the pedals. */
export const LOWEST_RATIO = 0.75;
/** The heaviest gear. */
export const HIGHEST_RATIO = 4.8;
/** Rolling circumference of a 700×28c road wheel in metres. */
export const WHEEL_CIRCUMFERENCE_M = 2.1;
/** Gear 12 of 24 (ratio 1.82): about 21 km/h at 90 rpm, a calm start on the flat. */
export const DEFAULT_GEAR = 11;

/** How much heavier each gear is than the one before: about 8%. */
const step = (HIGHEST_RATIO / LOWEST_RATIO) ** (1 / (GEAR_COUNT - 1));

/** The 24 ratios, easiest first, rounded to 0.01. */
export const GEAR_RATIOS: readonly number[] = Object.freeze(
	Array.from({ length: GEAR_COUNT }, (_, i) => Math.round(LOWEST_RATIO * step ** i * 100) / 100)
);

/** A shift result: the new gear and whether the table's end stopped the shift. */
export type Shifted = Readonly<{ gear: number; limited: boolean }>;

/** Shift by `by` gears (+ harder, − easier), stopping at the ends of the table. */
export function shift(gear: number, by: number): Shifted {
	const wanted = gear + Math.trunc(by);
	const next = Math.min(GEAR_COUNT - 1, Math.max(0, wanted));
	return { gear: next, limited: next !== wanted };
}

/** Choose a gear by index, refusing one outside the table (a controller's Gear Set). */
export function setGear(index: number): Result<number> {
	if (!Number.isInteger(index) || index < 0 || index >= GEAR_COUNT)
		return err(`Choose a gear from 1 to ${GEAR_COUNT}.`);
	return ok(index);
}

/** The ratio of a gear, read from the table. */
export const ratioOf = (gear: number): number =>
	GEAR_RATIOS[Math.min(GEAR_COUNT - 1, Math.max(0, Math.trunc(gear)))]!;

/**
 * Road speed in km/h that a cadence in rpm turns in a gear. A missing or invalid cadence
 * gives null, never a guessed speed; a measured 0 rpm is a stop.
 */
export function wheelSpeed(cadenceRpm: number | null, gear: number): number | null {
	if (cadenceRpm === null || !Number.isFinite(cadenceRpm) || cadenceRpm < 0) return null;
	return (cadenceRpm * ratioOf(gear) * WHEEL_CIRCUMFERENCE_M * 60) / 1000;
}

/** The gear as the rider reads it, counted from 1: `12/24`. */
export const gearLabel = (gear: number) => `${Math.trunc(gear) + 1}/${GEAR_COUNT}`;
