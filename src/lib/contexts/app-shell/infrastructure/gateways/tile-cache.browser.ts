// SPDX-License-Identifier: Apache-2.0
/**
 * @file Throws away the map pictures that were kept on the device.
 */

import { err, ok } from '$lib/shared-kernel/types';
import { TILE_CACHE } from '../../domain/basemap';
import type { TileCache } from '../../domain/ports';

/** The two things this file needs from the browser's store of files. */
type Caches = Pick<CacheStorage, 'delete' | 'has'>;

/** Reading the browser property can throw, so resolve Cache Storage per call. */
const browserCaches = (): Caches | undefined => globalThis.caches;

/** Delete the service worker's tile cache from the page and check that it is gone. */
export function browserTileCache(caches: () => Caches | undefined = browserCaches): TileCache {
	return {
		/** Removes all stored map pictures. */
		async clear() {
			try {
				const storage = caches();
				if (!storage) return err('cache storage is unavailable');
				await storage.delete(TILE_CACHE);
				return (await storage.has(TILE_CACHE)) ? err('the tile cache remains') : ok(undefined);
			} catch (cause) {
				return err(String(cause));
			}
		}
	};
}
