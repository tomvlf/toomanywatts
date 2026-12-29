// SPDX-License-Identifier: Apache-2.0
/**
 * @file Lists the models a Mistral key may use, so the settings UI can offer them as choices.
 */

import { err, type Result } from '$lib/shared-kernel/types';
import { parseAiKey } from '../../domain/model';
import type { AiKeyStore, AiModelCatalog, RideInProgress } from '../../domain/ports';

/** What listing models needs. */
type ListModelsDeps = Readonly<{
	/** Reads the saved key when no key is given. */
	store: AiKeyStore;
	/** Lists the models a key may use. */
	catalog: AiModelCatalog;
	/** Tells whether a ride is going on; nothing is sent then. */
	riding: RideInProgress;
}>;

/**
 * List the models available to a key. When a raw key is given (the connect form), it is
 * validated and used directly; otherwise the saved key is read. Nothing is stored.
 */
export const ListAiModels =
	(deps: ListModelsDeps) =>
	async (rawKey?: string): Promise<Result<readonly string[]>> => {
		if (deps.riding()) return err('AI waits until the ride ends.');
		if (rawKey !== undefined) {
			const key = parseAiKey(rawKey);
			if (!key.ok) return key;
			return deps.catalog.list(key.value);
		}
		const read = deps.store.read();
		if (!read.ok) return read;
		if (!read.value) return err('Connect a Mistral key first.');
		return deps.catalog.list(read.value.key);
	};
