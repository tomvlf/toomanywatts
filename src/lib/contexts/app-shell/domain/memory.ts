// SPDX-License-Identifier: Apache-2.0
/**
 * @file Stand-ins for the browser's storage, for tests.
 */

import { err, ok } from '$lib/shared-kernel/types';
import type { BasemapChoice } from './basemap';
import type { ColorSchemeChoice } from './color-scheme';
import type { LanguageChoice } from './language';
import type {
	BasemapPreferenceStore,
	ColorSchemePreferenceStore,
	LanguagePreferenceStore,
	TileCache
} from './ports';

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
		/** Remembers the choice. */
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
		/** Counts as cleared; there is nothing real to remove. */
		async clear() {
			if (failure) return err(failure);
			tiles.length = 0;
			return ok(undefined);
		}
	};
}

/** In-memory color scheme preference; `failure` makes every call report that storage error. */
export function memoryColorSchemeStore(
	initial: ColorSchemeChoice | null = null,
	failure?: string
): ColorSchemePreferenceStore & { readonly saved: ColorSchemeChoice | null } {
	let saved = initial;
	return {
		get saved() {
			return saved;
		},
		read: () => (failure ? err(failure) : ok(saved)),
		/** Remembers the choice. */
		write(choice) {
			if (failure) return err(failure);
			saved = choice;
			return ok(undefined);
		}
	};
}

/** In-memory language preference; `failure` makes every call report that storage error. */
export function memoryLanguageStore(
	initial: LanguageChoice | null = null,
	failure?: string
): LanguagePreferenceStore & { readonly saved: LanguageChoice | null } {
	let saved = initial;
	return {
		get saved() {
			return saved;
		},
		read: () => (failure ? err(failure) : ok(saved)),
		/** Remembers the choice. */
		write(choice) {
			if (failure) return err(failure);
			saved = choice;
			return ok(undefined);
		}
	};
}
