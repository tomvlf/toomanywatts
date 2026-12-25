// SPDX-License-Identifier: Apache-2.0
import type { RecordingRepository } from '../../../analysis/domain/ports';
import { withTrainingDB } from '../db';
import { sharedRows } from '../shared-rows';
import { summarizeRecording } from '../../../analysis/domain/ports';
import { rebuildSummaries, storedSummaries, withSport } from '../digests';
export { planRepository } from './plan.idb';

const name = 'analysis.recordings';
/** One read of the history for every query on a page, with the same defaults as a lookup. */
const list = sharedRows(name, () =>
	withTrainingDB(async (db) => (await db.getAll(name)).map(withSport))
);
/** The stored summaries, or made on the spot from the full rows while they are missing. */
const summaries = sharedRows(name, async () => {
	const stored = await storedSummaries();
	if (stored) return stored;
	const rows = await list();
	void rebuildSummaries();
	return rows.map(summarizeRecording);
});

/** Supply analysis with recording reads that also handle pre-sport data. */
export const recordingRepository = (): RecordingRepository => ({
	list,
	summaries,
	/** Preserve undefined for missing rows instead of constructing a default record. */
	get: (id) =>
		withTrainingDB(async (db) => {
			const row = await db.get(name, id);
			return row && withSport(row);
		}),
	many: (ids) =>
		withTrainingDB(async (db) => {
			const { store } = db.transaction(name);
			const rows = await Promise.all(ids.map((id) => store.get(id)));
			return rows.flatMap((row) => (row ? [withSport(row)] : []));
		})
});
