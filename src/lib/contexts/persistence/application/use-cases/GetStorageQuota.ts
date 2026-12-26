// SPDX-License-Identifier: Apache-2.0
/**
 * @file Answers "how much room does my data take, and is it safe from being cleared?".
 */

import { ok, type ClockPort, type Result } from '$lib/shared-kernel/types';
import type { StorageQuota } from '../dto';
import type { PersistRequestLog, StorageQuotaPort } from '../../domain/ports';

/**
 * Read the origin's storage estimate and eviction protection together for Settings, with the
 * last request's outcome. A manual request is remembered like the one made at launch; denial
 * is a valid false status, distinct from failing to read either browser API.
 */
export function GetStorageQuota(
	storage: StorageQuotaPort,
	log: PersistRequestLog,
	clock: ClockPort
) {
	return async (requestPersistence = false): Promise<Result<StorageQuota>> => {
		const status = await (requestPersistence ? storage.persist() : storage.persisted());
		if (!status.ok) return status;
		if (requestPersistence) {
			const written = log.write({ granted: status.value, at: clock.now() });
			if (!written.ok) return written;
		}
		const lastRequest = log.read();
		if (!lastRequest.ok) return lastRequest;

		const estimate = await storage.estimate();
		return estimate.ok
			? ok({ ...estimate.value, persistent: status.value, lastRequest: lastRequest.value })
			: estimate;
	};
}
