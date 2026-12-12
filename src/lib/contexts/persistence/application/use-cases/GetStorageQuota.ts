import { ok, type Result } from '$lib/shared-kernel/types';
import type { StorageQuota } from '../dto';
import type { StorageQuotaPort } from '../../domain/ports';

export function GetStorageQuota(storage: StorageQuotaPort) {
	return async (requestPersistence = false): Promise<Result<StorageQuota>> => {
		const status = await (requestPersistence ? storage.persist() : storage.persisted());
		if (!status.ok) return status;

		const estimate = await storage.estimate();
		return estimate.ok ? ok({ ...estimate.value, persistent: status.value }) : estimate;
	};
}
