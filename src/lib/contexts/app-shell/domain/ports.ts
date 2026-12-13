// SPDX-License-Identifier: Apache-2.0
import type { Result } from '$lib/shared-kernel/types';
import type { BasemapChoice } from './basemap';
export type { ClockPort } from '$lib/shared-kernel/types';

/**
 * Device-local basemap preference. It is a display setting, not training data, so it
 * stays out of backups and is removed by a full local erase.
 */
export interface BasemapPreferenceStore {
	/** Null when nothing valid was ever chosen; callers then use the default. */
	read(): Result<BasemapChoice | null>;
	write(choice: BasemapChoice): Result<void>;
}
