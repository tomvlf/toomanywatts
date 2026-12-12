// SPDX-License-Identifier: Apache-2.0
import { ok, type Result } from '$lib/shared-kernel/types';
import type { StorageQuota } from '../dto';
import type { StorageQuotaPort } from '../../domain/ports';

/**
 * Read the origin's storage estimate and eviction protection together for Settings.
 * Only a user request may ask for protection; denial is a valid false status,
 * distinct from failing to read either browser API.
 */
export function GetStorageQuota(storage: StorageQuotaPort) {
	return async (requestPersistence = false): Promise<Result<StorageQuota>> => {
		const status = await (requestPersistence ? storage.persist() : storage.persisted());
		if (!status.ok) return status;

		const estimate = await storage.estimate();
		return estimate.ok ? ok({ ...estimate.value, persistent: status.value }) : estimate;
	};
}
