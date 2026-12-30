// SPDX-License-Identifier: Apache-2.0
/**
 * @file What happens when the athlete picks another language.
 */

import { err, ok, type Result } from '$lib/shared-kernel/types';
import { isLanguageChoice } from '../../domain/language';
import type { LanguagePreferenceStore } from '../../domain/ports';
import type { LanguageDto } from '../dto';

/**
 * Save the athlete's language from Settings. Only known choices are accepted, so a stored
 * value can never select a locale the app does not ship messages for.
 */
export const ChooseLanguage =
	(store: LanguagePreferenceStore) =>
	(choice: unknown): Result<LanguageDto> => {
		if (!isLanguageChoice(choice)) return err(`Unknown language: ${String(choice)}`);
		const saved = store.write(choice);
		if (!saved.ok) return saved;
		return ok({ choice });
	};
