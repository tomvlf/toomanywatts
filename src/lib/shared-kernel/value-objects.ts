// SPDX-License-Identifier: Apache-2.0
import { err, ok, type Result } from './types';

// Brands prevent mixing units in TypeScript; persisted data is still plain numbers.
type Quantity<Unit extends string> = number & { readonly unit: Unit };
export type Pace = Quantity<'s/km'>;
/** Validate before branding. Faster means fewer seconds per km; zero is not a stopped pace. */
export function pace(secondsPerKm: number): Result<Pace> {
	return Number.isFinite(secondsPerKm) && secondsPerKm > 0
		? ok(secondsPerKm as Pace)
		: err('Pace must be positive seconds per kilometre.');
}
export type Power = Quantity<'W'>;
export type Duration = Quantity<'s'>;
export type Zone = 1 | 2 | 3 | 4 | 5 | 6 | 7;
export type Cadence = Quantity<'rpm'>;
export type Timestamp = Quantity<'ms'>;
export type LatLng = Readonly<{ lat: number; lng: number }>;
export type Elevation = Quantity<'altitude-m'>;
export type Distance = Quantity<'m'>;
