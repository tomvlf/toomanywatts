// SPDX-License-Identifier: Apache-2.0
/**
 * @file Answers "which language does the app speak?".
 */

import { ok, type Result } from '$lib/shared-kernel/types';
import type { Locale } from '$lib/shared-kernel/locale';
import { DEFAULT_LANGUAGE, resolveLocale, type LanguageChoice } from '../../domain/language';
import type { LanguagePreferenceStore } from '../../domain/ports';
import type { LanguageDto } from '../dto';

/** Read the athlete's language. If nothing was chosen, the browser's languages decide. */
export const readLanguage =
	(store: LanguagePreferenceStore) => (): Result<LanguageDto> => {
		const stored = store.read();
		if (!stored.ok) return stored;
		return ok({ choice: stored.value ?? DEFAULT_LANGUAGE });
	};

/** The locale a choice speaks, given the browser's languages. */
export const languageFor = (
	choice: LanguageChoice,
	browserLanguages: readonly string[]
): Locale => resolveLocale(choice, browserLanguages);
