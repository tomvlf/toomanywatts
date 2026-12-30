// SPDX-License-Identifier: Apache-2.0
/**
 * @file The names of the languages, for the chooser and the Settings map. Presentation only:
 * the domain's closed list stays the guard; a test keeps the two in step.
 */

import type { Locale } from '$lib/shared-kernel/locale';
import type { LanguageChoice } from '../application/dto';

/** Every language choice in chooser order, the browser default first. */
export const LANGUAGE_OPTIONS: readonly LanguageChoice[] = ['system', 'en', 'fr', 'nl'];

/** Each language named in its own tongue, the same in every locale. */
export const LANGUAGE_NAMES: Record<Locale, string> = {
	en: 'English',
	fr: 'Français',
	nl: 'Nederlands'
};
