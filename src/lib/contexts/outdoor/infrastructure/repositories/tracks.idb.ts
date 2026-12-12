// SPDX-License-Identifier: Apache-2.0
import { err, ok, type Result } from '$lib/shared-kernel/types';
import type { RecordStorePort } from '../../../persistence/domain/ports';
import type { StoredTrack, Track } from '../../domain/model';
import type { TrackRepository } from '../../domain/ports';
import { encodeTrack, upgradeTrackRow } from '../acl/polyline';

/**
 * Track storage over the shared IndexedDB store. Rows are stored polyline-encoded; reads
 * upgrade every earlier generation, so legacy flat rows keep working without a migration.
 * Corrupt encoded rows are skipped on list and read as absent rather than blocking storage.
 */
export function trackRepository(store: RecordStorePort<StoredTrack>): TrackRepository {
	return {
		async list() {
			const rows = await store.list();
			const tracks: Track[] = [];
			for (const row of rows) {
				const track = upgradeTrackRow(row);
				if (track.ok) tracks.push(track.value);
			}
			return tracks;
		},
		async get(id) {
			const row = await store.get(id);
			if (!row) return undefined;
			const track = upgradeTrackRow(row);
			return track.ok ? track.value : undefined;
		},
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
