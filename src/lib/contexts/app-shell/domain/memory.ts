// SPDX-License-Identifier: Apache-2.0
import { err, ok } from '$lib/shared-kernel/types';
import type { BasemapChoice } from './basemap';
import type { BasemapPreferenceStore, TileCache } from './ports';

/** In-memory basemap preference; `failure` makes every call report that storage error. */
export function memoryBasemapStore(
	initial: BasemapChoice | null = null,
	failure?: string
): BasemapPreferenceStore & { readonly saved: BasemapChoice | null } {
	let saved = initial;
	return {
		get saved() {
			return saved;
		},
		read: () => (failure ? err(failure) : ok(saved)),
		write(choice) {
			if (failure) return err(failure);
			saved = choice;
			return ok(undefined);
		}
	};
}

/** In-memory tile cache holding `tiles` URLs; `failure` makes clearing report that error. */
export function memoryTileCache(
	tiles: string[] = [],
	failure?: string
): TileCache & { readonly tiles: readonly string[] } {
	return {
		tiles,
		async clear() {
			if (failure) return err(failure);
			tiles.length = 0;
			return ok(undefined);
		}
	};
}
