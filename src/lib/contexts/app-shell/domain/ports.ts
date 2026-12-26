// SPDX-License-Identifier: Apache-2.0
/**
 * @file What the app needs from the browser to remember the map and the colours.
 */

import type { Result } from '$lib/shared-kernel/types';
import type { BasemapChoice } from './basemap';
import type { ColorSchemeChoice } from './color-scheme';
export type { ClockPort } from '$lib/shared-kernel/types';

/**
 * Device-local basemap preference. It is a display setting, not training data, so it
 * stays out of backups and is removed by a full local erase.
 */
export interface BasemapPreferenceStore {
	/** Null when nothing valid was ever chosen; callers then use the default. */
	read(): Result<BasemapChoice | null>;
	/** Remember the choice. */
	write(choice: BasemapChoice): Result<void>;
}

/** The on-device copy of viewed map tiles, kept by the service worker. */
export interface TileCache {
	/** Delete every cached tile; succeeds when there was nothing to delete. */
	clear(): Promise<Result<void>>;
}

/**
 * Device-local color scheme. A display setting, like the basemap: kept out of backups and
 * removed by a full local erase.
 */
export interface ColorSchemePreferenceStore {
	/** Null when nothing valid was ever chosen; callers then use the default. */
	read(): Result<ColorSchemeChoice | null>;
	/** Remember the choice. */
	write(choice: ColorSchemeChoice): Result<void>;
}
