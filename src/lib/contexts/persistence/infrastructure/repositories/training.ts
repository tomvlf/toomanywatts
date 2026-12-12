// SPDX-License-Identifier: Apache-2.0
import type { ChatRepository } from '../../../ai-chat/domain/ports';
import type { RecordingRepository } from '../../../analysis/domain/ports';
import type { Route, Track } from '../../../outdoor/domain/ports';
import { normalizeRouteRow, normalizeTrackRow } from '../../../outdoor/domain/ports';
import type { Reader } from '$lib/shared-kernel/types';
import { withTrainingDB } from '../db';
import { defaultSport } from '$lib/shared-kernel/sports';
export { planRepository } from './plan.idb';

type ReadOnlyStores = 'ai-chat.conversations' | 'analysis.recordings';
/** Build a read-only port over one store, opening a short-lived connection per query. */
function reader<S extends ReadOnlyStores>(name: S) {
	/** Supply a missing sport on read only; leave chat and existing sport identifiers untouched. */
	function normalize<T extends { id: string }>(row: T) {
		return name === 'ai-chat.conversations' || 'sport' in row
			? row
			: { ...row, sport: defaultSport };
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

/** Give chat queries access to local conversations without applying training defaults. */
export const conversationRepository = (): ChatRepository => reader('ai-chat.conversations');
/** Supply analysis with recording reads that also handle pre-sport data. */
export const recordingRepository = (): RecordingRepository => reader('analysis.recordings');
/** Expose saved route paths to outdoor queries, upgrading rows from every app generation. */
export const routeRepository = (): Reader<Route> => ({
	list: () =>
		withTrainingDB(async (db) => (await db.getAll('outdoor.routes')).map(normalizeRouteRow)),
	get: (id: string) =>
		withTrainingDB(async (db) => {
			const row = await db.get('outdoor.routes', id);
			return row && normalizeRouteRow(row);
		})
});
/** Read recorded GPS tracks separately from planned routes, preserving the segments. */
export const trackRepository = (): Reader<Track> => ({
	list: () =>
		withTrainingDB(async (db) => (await db.getAll('outdoor.tracks')).map(normalizeTrackRow)),
	get: (id: string) =>
		withTrainingDB(async (db) => {
			const row = await db.get('outdoor.tracks', id);
			return row && normalizeTrackRow(row);
		})
});
