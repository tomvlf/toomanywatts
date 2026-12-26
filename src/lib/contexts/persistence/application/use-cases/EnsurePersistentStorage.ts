// SPDX-License-Identifier: Apache-2.0
/**
 * @file Asks the browser not to throw the training data away when the device runs out of room.
 */

import { ok, type ClockPort, type Result } from '$lib/shared-kernel/types';
import type { PersistRequestLog, StorageQuotaPort } from '../../domain/ports';

/**
 * Ask the browser to protect local data from eviction, once per launch, while it is not yet
 * protected. Chromium decides silently (no prompt), so this needs no user gesture. The outcome
 * and its date are remembered so Settings can offer a manual retry only after a refusal.
 */
export function EnsurePersistentStorage(
	storage: StorageQuotaPort,
	log: PersistRequestLog,
	clock: ClockPort
) {
	return async (): Promise<Result<boolean>> => {
		const current = await storage.persisted();
		if (!current.ok || current.value) return current;
		const granted = await storage.persist();
		if (!granted.ok) return granted;
		const written = log.write({ granted: granted.value, at: clock.now() });
		return written.ok ? ok(granted.value) : written;
	};
}
