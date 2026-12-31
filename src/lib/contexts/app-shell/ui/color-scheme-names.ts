// SPDX-License-Identifier: Apache-2.0
/**
 * @file The choices of the colour scheme chooser, in chooser order. The names the athlete
 * sees are display words and live in the messages catalog (`scheme_*` keys); this file holds
 * only the closed list of choices.
 */

import type { ColorSchemeChoice } from '../application/dto';
import { messages } from './messages';

/** Every color scheme in chooser order. */
export const COLOR_SCHEMES: readonly ColorSchemeChoice[] = [
	'system',
	'brand',
	'sage',
	'paper',
	'slate',
	'charcoal',
	'dusk',
	'volt',
	'graphite',
	'plum'
];

/** The name of one color scheme, in the active language. */
export const colorSchemeName = (choice: ColorSchemeChoice): string =>
	messages()[`scheme_${choice}`];
