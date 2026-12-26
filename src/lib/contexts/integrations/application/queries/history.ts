// SPDX-License-Identifier: Apache-2.0
/**
 * @file Answers "how far did the import get?".
 */

import { ok, type Result } from '$lib/shared-kernel/types';
import { addDays, type Day } from '../../domain/history';
import type { ConnectionStore, ImportStateStore } from '../../domain/ports';

/** How far the connected athlete's history import got, for the Settings card. */
export type ImportStatus = Readonly<{
	/** The first day asked for. */
	from: Day;
	/** The last day fully imported; null before the first window finished. */
	through: Day | null;
}>;

/** How far the Intervals.icu history import got; null when not connected. */
export const readImportStatus =
	(store: ConnectionStore, state: ImportStateStore) => (): Result<ImportStatus | null> => {
		const connection = store.read();
		if (!connection.ok) return connection;
		const read = state.read();
		if (!read.ok) return read;
		const row = read.value;
		if (!connection.value || !row || row.athleteId !== connection.value.athleteId) return ok(null);
		return ok({ from: row.from, through: row.next > row.from ? addDays(row.next, -1) : null });
	};
