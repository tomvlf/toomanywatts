// SPDX-License-Identifier: Apache-2.0
/**
 * @file Answers "which colours does the app use?".
 */

import { ok, type Result } from '$lib/shared-kernel/types';
import {
	DEFAULT_COLOR_SCHEME,
	isDarkScheme,
	resolveColorScheme,
	type ColorScheme,
	type ColorSchemeChoice
} from '../../domain/color-scheme';
import type { ColorSchemePreferenceStore } from '../../domain/ports';
import type { ColorSchemeDto } from '../dto';

/** Read the athlete's color scheme. If nothing was chosen, the device preference is used. */
export const readColorScheme =
	(store: ColorSchemePreferenceStore) => (): Result<ColorSchemeDto> => {
		const stored = store.read();
		if (!stored.ok) return stored;
		return ok({ choice: stored.value ?? DEFAULT_COLOR_SCHEME });
	};

/** The palette a choice draws with and whether it is dark, for the document root. */
export const colorSchemeFor = (
	choice: ColorSchemeChoice,
	prefersDark: boolean
): Readonly<{ scheme: ColorScheme; dark: boolean }> => {
	const scheme = resolveColorScheme(choice, prefersDark);
	return { scheme, dark: isDarkScheme(scheme) };
};
