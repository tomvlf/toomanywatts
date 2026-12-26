// SPDX-License-Identifier: Apache-2.0
/**
 * @file Saves the weight of the bike.
 */

import type { Result } from '$lib/shared-kernel/types';
import { bikeWeight } from '../../domain/bike';
import type { BikeWeightStore } from '../../domain/ports';

/** Remember the bike weight on this device after checking it is 3 to 30 kg. */
export const ChooseBikeWeight =
	(store: BikeWeightStore) =>
	(kg: number): Result<number> => {
		const valid = bikeWeight(kg);
		if (!valid.ok) return valid;
		const written = store.write(valid.value);
		return written.ok ? valid : written;
	};
