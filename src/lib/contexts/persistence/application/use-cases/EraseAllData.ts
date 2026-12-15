// SPDX-License-Identifier: Apache-2.0
import { err } from '$lib/shared-kernel/types';
import { eraseToken } from '../../domain/confirmation';
import type { EraseStore } from '../../domain/ports';

/** Require the exact erase token before starting irreversible cleanup. */
export function EraseAllData(store: EraseStore) {
	return async (confirmation: string) => {
		if (confirmation !== eraseToken) return err(`Type ${eraseToken} to erase all local data.`);
		return store.eraseAll();
	};
}
