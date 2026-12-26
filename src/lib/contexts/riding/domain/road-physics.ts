// SPDX-License-Identifier: Apache-2.0
/**
 * @file How much power it takes to ride at a speed on a slope.
 */

import { pedalPowerAt } from '$lib/shared-kernel/road-model';

/**
 * The pedal power in whole watts that a rider of `massKg` (rider plus bike) needs to hold
 * `speedKmh` on `gradePercent`, from the shared road model. A missing speed or mass gives
 * null, so virtual shifting holds its last target instead of inventing one.
 */
export function powerAt(
	speedKmh: number | null,
	gradePercent: number,
	massKg: number | null
): number | null {
	if (speedKmh === null || massKg === null) return null;
	const power = pedalPowerAt(speedKmh, gradePercent, { massKg });
	return power.ok ? Math.round(power.value) : null;
}
