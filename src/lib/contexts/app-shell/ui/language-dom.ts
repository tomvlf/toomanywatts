// SPDX-License-Identifier: Apache-2.0
/**
 * @file Changes the language the page itself speaks.
 */

import { applyLocale } from '$lib/ui/i18n.svelte';
import type { LanguageChoice } from '../application/dto';
import { languageFor } from '../application/queries/language';

/**
 * Speak a saved choice now: resolve it against the browser's languages and set the kernel
 * holder and the reactive mirror together, so pure code and templates change as one. The
 * layout keys its pages on the mirror, which re-mounts them in the new words.
 */
export function applyLanguageChoice(
	choice: LanguageChoice,
	browserLanguages: readonly string[] = globalThis.navigator?.languages ?? []
): void {
	applyLocale(languageFor(choice, browserLanguages));
}
