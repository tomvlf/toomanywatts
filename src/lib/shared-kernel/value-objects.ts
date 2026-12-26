// SPDX-License-Identifier: Apache-2.0
/**
 * @file Numbers that carry their unit in the code, so that watts can never be used as seconds by mistake.
 */

import { err, ok, type Result } from './types';

// Brands prevent mixing units in TypeScript; persisted data is still plain numbers.
/**
 * A number marked with a unit. The mark exists only while the code is checked, not while the app
 * runs.
 */
type Quantity<Unit extends string> = number & { readonly unit: Unit };
/** Pace in seconds per kilometre. */
export type Pace = Quantity<'s/km'>;
/** Validate before branding. Faster means fewer seconds per km; zero is not a stopped pace. */
export function pace(secondsPerKm: number): Result<Pace> {
	return Number.isFinite(secondsPerKm) && secondsPerKm > 0
		? ok(secondsPerKm as Pace)
		: err('Pace must be positive seconds per kilometre.');
}
/** Power in watts. */
export type Power = Quantity<'W'>;
/** A duration in seconds. */
export type Duration = Quantity<'s'>;
/** A training zone, 1 to 7. */
export type Zone = 1 | 2 | 3 | 4 | 5 | 6 | 7;
/** Cadence in revolutions (or steps) per minute. */
export type Cadence = Quantity<'rpm'>;
/** A moment in Unix milliseconds. */
export type Timestamp = Quantity<'ms'>;
/** A position in degrees. */
export type LatLng = Readonly<{ lat: number; lng: number }>;
/** Altitude in metres. */
export type Elevation = Quantity<'altitude-m'>;
/** A distance in metres. */
export type Distance = Quantity<'m'>;
