// SPDX-License-Identifier: Apache-2.0
/**
 * @file Keeps the heatmaps up to date.
 */

import { err, ok, type ClockPort, type Result } from '$lib/shared-kernel/types';
import { sportId, type SportId } from '$lib/shared-kernel/sports';
import type { TrackLines, TrackStartReader } from '$lib/contexts/outdoor/domain/ports';
import type { HeatmapOverviewRepository } from '../../../domain/ports';
import { ALL_SPORTS, isHeatmapSport } from '../../../domain/terrain/heatmap';
import { BuildHeatmapOverview, type HeatmapOverviewCompute } from './GetHeatmapOverview';

/** What one refresh did: GPS sports seen, and maps it had to build (all sports is one more). */
export type HeatmapRefresh = Readonly<{ sports: number; built: number }>;

/**
 * Whether a whole refresh ever finished at this version, from the sports with a map. All
 * sports comes last, so without it a refresh was cut off; on its own the page made it, while
 * it opened before the first refresh.
 */
export const heatmapsPrepared = (sports: readonly SportId[]): boolean =>
	sports.includes(ALL_SPORTS) && sports.length > 1;

/**
 * Bring every sport's heatmap up to date in the background, so the page only reads.
 * The stored lines are read once, undecoded; each GPS sport's overview and street
 * detail are rebuilt when their input changed and left alone when it did not. The all-sports
 * ones are kept current the same way whenever any GPS sport has tracks.
 */
export function RefreshHeatmaps(deps: {
	/** Reads all saved lines. */
	readTracks: () => Promise<readonly TrackLines[]>;
	/** Tells when each ride began. */
	trackStarts: TrackStartReader;
	/** Where the maps are kept. */
	overviews: HeatmapOverviewRepository;
	/** Does the calculations. */
	computeOverview: HeatmapOverviewCompute;
	/** The current time. */
	clock: ClockPort;
}) {
	return async (): Promise<Result<HeatmapRefresh>> => {
		let tracks: readonly TrackLines[];
		try {
			tracks = await deps.readTracks();
		} catch (error) {
			return err(`Cannot read the saved tracks: ${String(error)}`);
		}
		const sports = [...new Set(tracks.map((track) => sportId(track.sport)))].filter(
			(sport): sport is SportId => isHeatmapSport(sport)
		);
		if (!sports.length) return ok({ sports: 0, built: 0 });
		const starts = await deps.trackStarts.starts();
		if (!starts.ok) return starts;
		const overview = BuildHeatmapOverview({
			overviews: deps.overviews,
			compute: deps.computeOverview,
			clock: deps.clock
		});
		let built = 0;
		for (const sport of [...sports, ALL_SPORTS]) {
			const done = await overview({ sport, tracks, starts: starts.value });
			if (!done.ok) return done;
			if (done.value.built) built++;
		}
		return ok({ sports: sports.length, built });
	};
}
