// SPDX-License-Identifier: Apache-2.0
import type { TrackLines, TrackStartReader } from '$lib/contexts/outdoor/domain/ports';
import type { SportId } from '$lib/shared-kernel/sports';
import { err, ok, type ID, type Result } from '$lib/shared-kernel/types';
import type { RecordingRepository } from '../../../domain/ports';
import { ALL_SPORTS, tracksOfSport } from '../../../domain/terrain/heatmap';
import type { RoadSearchPort, RoadSpot } from '../../../domain/terrain/roads-nearby';

/** One activity that used the road; one without a recording only has its GPS track to open. */
export type ActivityOnRoad = Readonly<{
	id: ID;
	page: 'activity' | 'track';
	name: string | null;
	sport: SportId;
	at: number | null;
	distanceM: number | null;
}>;

/** Fixes handed over at once: small enough that copying them never holds up the page. */
const BATCH_FIXES = 10_000;

/**
 * The activities behind a road of the heatmap, newest first and undated ones last. The first
 * question reads every saved line, the next ones only ask; `close` forgets the lines, so the
 * question after new rides reads them again.
 */
export function FindActivitiesOnRoad(deps: {
	readTracks: () => Promise<readonly TrackLines[]>;
	trackStarts: TrackStartReader;
	recordings: Pick<RecordingRepository, 'summaries'>;
	search: RoadSearchPort;
}) {
	const hand = async (): Promise<Result<void>> => {
		const started = deps.search.start();
		if (!started.ok) return started;
		if (!started.value) return ok(undefined);
		let batch: TrackLines[] = [];
		let fixes = 0;
		for (const track of tracksOfSport(await deps.readTracks(), ALL_SPORTS)) {
			batch.push(track);
			fixes += track.fixes;
			if (fixes < BATCH_FIXES) continue;
			const added = deps.search.add(batch);
			if (!added.ok) return added;
			[batch, fixes] = [[], 0];
			await new Promise((resolve) => setTimeout(resolve));
		}
		return deps.search.add(batch);
	};
	const find = async (
		sport: SportId,
		spot: RoadSpot
	): Promise<Result<readonly ActivityOnRoad[]>> => {
		try {
			const ready = await hand();
			if (!ready.ok) {
				deps.search.close();
				return ready;
			}
			const found = await deps.search.near(sport, spot);
			if (!found.ok) return found;
			if (!found.value.length) return ok([]);
			const [recordings, starts] = await Promise.all([
				deps.recordings.summaries(),
				deps.trackStarts.starts()
			]);
			if (!starts.ok) return starts;
			const byTrack = new Map(
				recordings.flatMap((row) => (row.trackId ? [[row.trackId, row]] : []))
			);
			const rows = found.value.map(({ id: trackId, sport: tracked }): ActivityOnRoad => {
				const row = byTrack.get(trackId);
				const at = row?.recordedAt || starts.value.get(trackId) || null;
				return row
					? {
							id: row.id,
							page: 'activity',
							name: row.name ?? null,
							sport: tracked,
							at,
							distanceM: row.summary?.distanceM ?? null
						}
					: { id: trackId, page: 'track', name: null, sport: tracked, at, distanceM: null };
			});
			return ok(rows.sort((a, b) => (b.at ?? -Infinity) - (a.at ?? -Infinity) || 0));
		} catch (error) {
			// Half the lines would answer with half the rides.
			deps.search.close();
			return err(`Cannot read the saved tracks: ${String(error)}`);
		}
	};
	let last: Promise<unknown> = Promise.resolve();
	return {
		/** One question at a time, so none is asked while the lines are still coming in. */
		find(sport: SportId, spot: RoadSpot): Promise<Result<readonly ActivityOnRoad[]>> {
			const answer = last.then(() => find(sport, spot));
			last = answer;
			return answer;
		},
		/** After the question being answered: stopping halfway would show the athlete an error. */
		close() {
			last = last.then(() => deps.search.close());
		}
	};
}
