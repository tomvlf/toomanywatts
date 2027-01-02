// SPDX-License-Identifier: Apache-2.0
/**
 * @file The sentences the coach's read models build, in every language. They live beside the
 * queries because those may not read the pages' own catalogs.
 */

import { getLocale, type Locale } from '$lib/shared-kernel/locale';
import { en, type CoachWords } from './en';
import { fr } from './fr';
import { nl } from './nl';

/** Every language's words. */
export const COACH_WORDS: Readonly<Record<Locale, CoachWords>> = { en, fr, nl };

/** The words of the active language. Read them on every call: the language can change. */
export const coachWords = (): CoachWords => COACH_WORDS[getLocale()];
