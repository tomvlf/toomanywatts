// SPDX-License-Identifier: Apache-2.0
/**
 * @file Answers "how heavy is the bike?".
 */

import { ok, type Result } from '$lib/shared-kernel/types';
import { bikeWeight, DEFAULT_BIKE_KG } from '../../domain/bike';
import type { BikeWeightStore } from '../../domain/ports';

/** The bike weight in kg: the stored one when valid, else the stated 9 kg bike. */
export const readBikeWeight = (store: BikeWeightStore) => (): Result<number> => {
	const stored = store.read();
	if (!stored.ok) return stored;
	if (stored.value === null) return ok(DEFAULT_BIKE_KG);
	const valid = bikeWeight(stored.value);
	return valid.ok ? valid : ok(DEFAULT_BIKE_KG);
};
