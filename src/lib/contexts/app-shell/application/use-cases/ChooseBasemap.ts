// SPDX-License-Identifier: Apache-2.0
/**
 * @file What happens when the athlete turns the map pictures on or off.
 */

import { err, ok, type Result } from '$lib/shared-kernel/types';
import { isBasemapChoice } from '../../domain/basemap';
import type { BasemapPreferenceStore, TileCache } from '../../domain/ports';
import type { BasemapDto } from '../dto';
import { basemapDto } from '../queries/basemap';

/**
 * Save the athlete's basemap choice from Settings. Only known providers are accepted, so
 * a choice can never point maps at a host the CSP does not allow. Turning tiles off saves
 * the choice first, so no further tile is requested, then deletes the cached tiles.
 */
export const ChooseBasemap =
	(store: BasemapPreferenceStore, tileCache: TileCache) =>
	async (choice: unknown): Promise<Result<BasemapDto>> => {
		if (!isBasemapChoice(choice)) return err(`Unknown map background: ${String(choice)}`);
		const saved = store.write(choice);
		if (!saved.ok) return saved;
		if (choice === 'none') {
			const cleared = await tileCache.clear();
			if (!cleared.ok)
				return err(
					`Map tiles are off, but the tiles kept on this device could not be deleted: ${cleared.error}`
				);
		}
		return ok(basemapDto(choice));
	};
