// SPDX-License-Identifier: Apache-2.0
/**
 * @file Turns daily training load into fitness and fatigue.
 */

/**
 * Fitness and fatigue time constants in days (Banister model, Allen 2019), the same for
 * everyone. Personal constants need repeated performance tests to fit, which are not here.
 */
export const CHRONIC_DAYS = 42;
/** Fatigue looks back about this many days. */
const ACUTE_DAYS = 7;

/** Fitness (`ctl`) and fatigue (`atl`): exponentially weighted averages of daily load. */
export type LoadAverages = Readonly<{ ctl: number; atl: number }>;
/** Before the first activity. */
export const NO_LOAD: LoadAverages = { ctl: 0, atl: 0 };

/** The averages one day later, after that day's load; a rest day has zero load. */
export const nextDay = ({ ctl, atl }: LoadAverages, load: number): LoadAverages => ({
	ctl: ctl + (load - ctl) / CHRONIC_DAYS,
	atl: atl + (load - atl) / ACUTE_DAYS
});
