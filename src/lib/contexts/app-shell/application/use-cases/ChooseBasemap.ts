// SPDX-License-Identifier: Apache-2.0
import { err, ok, type Result } from '$lib/shared-kernel/types';
import { isBasemapChoice } from '../../domain/basemap';
import type { BasemapPreferenceStore } from '../../domain/ports';
import type { BasemapDto } from '../dto';
import { basemapDto } from '../queries/basemap';

/**
 * Save the athlete's basemap choice from Settings. Only known providers are accepted, so
 * a choice can never point maps at a host the CSP does not allow.
 */
export const ChooseBasemap =
	(store: BasemapPreferenceStore) =>
	(choice: unknown): Result<BasemapDto> => {
		if (!isBasemapChoice(choice)) return err(`Unknown map background: ${String(choice)}`);
		const saved = store.write(choice);
		if (!saved.ok) return saved;
		return ok(basemapDto(choice));
	};
