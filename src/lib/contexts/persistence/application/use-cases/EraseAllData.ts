// SPDX-License-Identifier: Apache-2.0
import { err } from '$lib/shared-kernel/types';
import { eraseToken } from '../../domain/confirmation';
import type { Clock, EraseStore } from '../../domain/ports';

/**
 * Require the exact erase token before starting irreversible cleanup.
 * The timestamp dates a transient checkpoint, not a surviving recovery copy.
 */
export function EraseAllData(store: EraseStore, clock: Clock) {
	return async (confirmation: string) => {
		if (confirmation !== eraseToken) return err(`Type ${eraseToken} to erase all local data.`);
		return store.eraseAll(new Date(clock.now()).toISOString());
	};
}
