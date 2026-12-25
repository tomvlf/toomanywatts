// SPDX-License-Identifier: Apache-2.0
import type { RecordingRepository } from '../../../analysis/domain/ports';
import { withTrainingDB } from '../db';
import { sharedRows } from '../shared-rows';
import { defaultSport } from '$lib/shared-kernel/sports';
export { planRepository } from './plan.idb';

const name = 'analysis.recordings';
/** Supply a missing sport on read only; leave existing sport identifiers untouched. */
function normalize<T extends { id: string }>(row: T) {
	return 'sport' in row ? row : { ...row, sport: defaultSport };
}
/** One read of the history for every query on a page, with the same defaults as a lookup. */
const list = sharedRows(name, () =>
	withTrainingDB(async (db) => (await db.getAll(name)).map(normalize))
);

/** Supply analysis with recording reads that also handle pre-sport data. */
export const recordingRepository = (): RecordingRepository => ({
	list,
	/** Preserve undefined for missing rows instead of constructing a default record. */
	get: (id: string) =>
		withTrainingDB(async (db) => {
			const row = await db.get(name, id);
			return row && normalize(row);
		})
});
