// SPDX-License-Identifier: Apache-2.0
// The seven zone names in words, easiest first, for the Athlete zones table. The domain's zone
// tables keep their own scientific names; this is the name the page shows (docs/prototypes/time-machine/a1-your-body.html).
// The words live in the message catalog and are read when a name is shown, so a language switch
// re-mounts with the new words.

import { messages, type Messages } from './messages';

/** The seven zone names, easiest first, as keys into the catalog's zone words. */
const ZONE_KEYS: readonly (keyof Messages['zones'])[] = [
	'very_easy',
	'zone_easy',
	'medium',
	'zone_hard',
	'very_hard',
	'all_out',
	'sprint'
];

/** The name of one zone by its index from 0; `--` beyond the seven. */
export const zoneName = (index: number): string => {
	const key = ZONE_KEYS[index];
	return key ? messages().zones[key] : '--';
};
