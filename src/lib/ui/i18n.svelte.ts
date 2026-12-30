// SPDX-License-Identifier: Apache-2.0
/**
 * @file The active language as reactive state for the UI. Pure code (formats, workers) reads the
 * shared kernel's holder; this mirror lets Svelte templates react when the language changes.
 * The layout keys its pages on `locale.active`, so a switch re-mounts them with the new words,
 * and every format call re-runs in the new locale. One object, so reads stay reactive.
 */

import { getLocale, setLocale, type Locale } from '$lib/shared-kernel/locale';

/** The active locale, reactive. The layout keys pages on `locale.active`. */
export const locale = $state({ active: getLocale() });

/**
 * Speak another locale: pure code and the reactive mirror change together, and the document
 * declares the language for assistive technology and translators.
 */
export function applyLocale(next: Locale): void {
	setLocale(next);
	locale.active = next;
	if (typeof document !== 'undefined') document.documentElement.lang = next;
}
