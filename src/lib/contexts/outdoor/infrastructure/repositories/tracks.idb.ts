// SPDX-License-Identifier: Apache-2.0
/**
 * @file Stores GPS tracks.
 */

import { err, ok } from '$lib/shared-kernel/types';
import type { RecordStorePort } from '../../../persistence/domain/ports';
import type { StoredTrack, Track } from '../../domain/model';
import type { TrackLines, TrackLinesReader, TrackRepository } from '../../domain/ports';
import { encodeTrack, trackLinesOf, upgradeTrackRow } from '../acl/polyline';

/**
 * Rows per page of the lines read. A stored hour at 1 Hz deserializes in about 3 ms on a
 * 4× throttled CPU, so a page of long rides still stays well inside one short task.
 */
export const TRACK_LINES_PAGE_ROWS = 4;

/**
 * Track storage over the shared IndexedDB store. Rows are stored polyline-encoded; reads
 * upgrade every earlier generation, so legacy flat rows keep working without a migration.
 * Corrupt encoded rows are skipped on list and read as absent rather than blocking storage.
 */
export function trackRepository(store: RecordStorePort<StoredTrack>): TrackRepository {
	return {
		/** All stored tracks. */
		async list() {
			const rows = await store.list();
			const tracks: Track[] = [];
			for (const row of rows) {
				const track = upgradeTrackRow(row);
				if (track.ok) tracks.push(track.value);
			}
			return tracks;
		},
		/** One track. */
		async get(id) {
			const row = await store.get(id);
			if (!row) return undefined;
			const track = upgradeTrackRow(row);
			return track.ok ? track.value : undefined;
		},
		/** Stores a track. */
		async save(track) {
			try {
				await store.putAll([encodeTrack(track)]);
				return ok(undefined);
			} catch (error) {
				return err(`Cannot save track: ${String(error)}`);
			}
		}
	};
}

/**
 * Every saved track's lines, page by page in ID order: each page is its own short read,
 * and only the polylines are kept, never the per-fix measurements. Nothing is decoded,
 * so a corrupt row is passed on for the consumer's decoder to skip.
 */
export function trackLinesReader(store: RecordStorePort<StoredTrack>): TrackLinesReader {
	return {
		/** The lines of all tracks, read a page at a time to save memory. */
		async lines() {
			const lines: TrackLines[] = [];
			let after: string | null = null;
			for (;;) {
				const rows = await store.listAfter(after, TRACK_LINES_PAGE_ROWS);
				for (const row of rows) lines.push(trackLinesOf(row));
				if (rows.length < TRACK_LINES_PAGE_ROWS) return lines;
				after = rows[rows.length - 1].id;
			}
		}
	};
}
