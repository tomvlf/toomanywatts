// SPDX-License-Identifier: Apache-2.0
/**
 * @file What happens when the athlete picks other colours.
 */

import { err, ok, type Result } from '$lib/shared-kernel/types';
import { isColorSchemeChoice } from '../../domain/color-scheme';
import type { ColorSchemePreferenceStore } from '../../domain/ports';
import type { ColorSchemeDto } from '../dto';

/**
 * Save the athlete's color scheme from Settings. Only known schemes are accepted, so a
 * stored value can never select a palette the stylesheet does not define.
 */
export const ChooseColorScheme =
	(store: ColorSchemePreferenceStore) =>
	(choice: unknown): Result<ColorSchemeDto> => {
		if (!isColorSchemeChoice(choice)) return err(`Unknown color scheme: ${String(choice)}`);
		const saved = store.write(choice);
		if (!saved.ok) return saved;
		return ok({ choice });
	};
