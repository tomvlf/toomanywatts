// SPDX-License-Identifier: Apache-2.0
/**
 * @file Answers "what is drawn under the maps?".
 */

import { ok, type Result } from '$lib/shared-kernel/types';
import { DEFAULT_BASEMAP, tileProviderFor, type BasemapChoice } from '../../domain/basemap';
import type { BasemapPreferenceStore } from '../../domain/ports';
import type { BasemapDto } from '../dto';

/** Copy the provider into a plain DTO so callers never hold the frozen domain constant. */
export function basemapDto(choice: BasemapChoice): BasemapDto {
	const provider = tileProviderFor(choice);
	return { choice, tiles: provider ? { ...provider } : null };
}

/** Read the athlete's basemap. If nothing was chosen, the offline grid is used. */
export const readBasemap = (store: BasemapPreferenceStore) => (): Result<BasemapDto> => {
	const stored = store.read();
	if (!stored.ok) return stored;
	return ok(basemapDto(stored.value ?? DEFAULT_BASEMAP));
};
