// SPDX-License-Identifier: Apache-2.0
import type { RecordingRepository } from '../../../analysis/domain/ports';
import { withTrainingDB } from '../db';
import { defaultSport } from '$lib/shared-kernel/sports';
export { planRepository } from './plan.idb';

/** Build a read-only port over the recordings store, opening a short-lived connection per query. */
function reader(name: 'analysis.recordings') {
	/** Supply a missing sport on read only; leave existing sport identifiers untouched. */
	function normalize<T extends { id: string }>(row: T) {
		return 'sport' in row ? row : { ...row, sport: defaultSport };
	}
	return {
		/** Apply the same compatibility defaults to bulk reads as to individual lookups. */
		list: () => withTrainingDB(async (db) => (await db.getAll(name)).map(normalize)),
		/** Preserve undefined for missing rows instead of constructing a default record. */
		get: (id: string) =>
			withTrainingDB(async (db) => {
				const row = await db.get(name, id);
				return row && normalize(row);
			})
	};
}

/** Supply analysis with recording reads that also handle pre-sport data. */
export const recordingRepository = (): RecordingRepository => reader('analysis.recordings');
