// SPDX-License-Identifier: Apache-2.0
/**
 * @file Answers "which account is connected?" and "was this activity uploaded?".
 */

import { ok, type ID, type Result } from '$lib/shared-kernel/types';
import type { IntervalsConnection, UploadRecord } from '../../domain/model';
import type { ConnectionStore, UploadLedger } from '../../domain/ports';
import { withoutKey } from '../use-cases/ConnectIntervals';

export type { IntervalsConnection, UploadRecord } from '../../domain/model';

/** Who is connected, without the key; null when this browser holds no link. */
export const readIntervalsConnection =
	(store: ConnectionStore) => (): Result<IntervalsConnection | null> => {
		const read = store.read();
		if (!read.ok) return read;
		return ok(read.value && withoutKey(read.value));
	};

/** This activity's upload to the connected athlete, or null when it has none. */
export const readUploadStatus =
	(store: ConnectionStore, ledger: UploadLedger) =>
	(activityId: ID): Result<UploadRecord | null> => {
		const connection = store.read();
		if (!connection.ok) return connection;
		if (!connection.value) return ok(null);
		const rows = ledger.list();
		if (!rows.ok) return rows;
		const athleteId = connection.value.athleteId;
		return ok(
			rows.value.find((row) => row.activityId === activityId && row.athleteId === athleteId) ?? null
		);
	};
