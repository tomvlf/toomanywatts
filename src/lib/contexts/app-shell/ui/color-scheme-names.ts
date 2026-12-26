// SPDX-License-Identifier: Apache-2.0
/**
 * @file The names of the colour schemes.
 */

import type { ColorSchemeChoice } from '../application/dto';

/** Every color scheme in chooser order, with the name the athlete sees. */
export const COLOR_SCHEMES: readonly (readonly [ColorSchemeChoice, string])[] = [
	['system', 'Match device'],
	['brand', 'Brand light'],
	['sage', 'Sage light'],
	['paper', 'Warm paper'],
	['slate', 'Slate night'],
	['charcoal', 'Soft charcoal'],
	['dusk', 'Dusk blue'],
	['volt', 'Volt'],
	['graphite', 'Graphite mono'],
	['plum', 'Deep plum']
];

/** The name of one color scheme. */
export const colorSchemeName = (choice: ColorSchemeChoice): string =>
	COLOR_SCHEMES.find(([value]) => value === choice)?.[1] ?? choice;
