// SPDX-License-Identifier: Apache-2.0
/**
 * @file The app shell's messages in every supported locale. Components read the active
 * locale's words with `messages()` once while mounting: the layout keys its pages on the
 * active locale, so switching the language re-mounts them with the new words. The layout
 * itself reads `catalogs` reactively instead.
 */

import { getLocale, type Locale } from '$lib/shared-kernel/locale';
import { en, type Messages } from './en';
import { fr } from './fr';
import { nl } from './nl';

export type { Messages };

/** Every locale's words, for reactive reads in the layout. */
export const catalogs: Record<Locale, Messages> = { en, fr, nl };

/** The active locale's words, read once at component init. */
export const messages = (): Messages => catalogs[getLocale()];
