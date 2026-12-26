// SPDX-License-Identifier: Apache-2.0
// The seven zone names in words, easiest first, for the Athlete zones table. The domain's zone
// tables keep their own scientific names; this is the name the page shows (docs/prototypes/time-machine/a1-your-body.html).

/** The seven zone names, easiest first. */
export const ZONE_NAMES = [
	'Very easy',
	'Easy',
	'Medium',
	'Hard',
	'Very hard',
	'All out',
	'Sprint'
] as const;

/** The name of one zone by its index from 0; `--` beyond the seven. */
export const zoneName = (index: number): string => ZONE_NAMES[index] ?? '--';
