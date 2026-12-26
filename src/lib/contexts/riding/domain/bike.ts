// SPDX-License-Identifier: Apache-2.0
/**
 * @file The weight of the bike, which counts when climbing.
 */

import { err, ok, type Result } from '$lib/shared-kernel/types';

/** Bike weight when the rider never set one; the clean-room spec's stated bike (decision 9). */
export const DEFAULT_BIKE_KG = 9;
/** The bike weights `bikeWeight` accepts, in kg. */
export const MIN_BIKE_KG = 3;
/** The heaviest bike, in kg. */
export const MAX_BIKE_KG = 30;

/** A bike weight in kg, rounded to 0.1 kg, within 3 to 30 kg. */
export function bikeWeight(kg: number): Result<number> {
	if (!Number.isFinite(kg)) return err('Enter the bike weight as a number of kilograms.');
	const rounded = Math.round(kg * 10) / 10;
	if (rounded < MIN_BIKE_KG || rounded > MAX_BIKE_KG)
		return err(`Enter a bike weight from ${MIN_BIKE_KG} to ${MAX_BIKE_KG} kg.`);
	return ok(rounded);
}
