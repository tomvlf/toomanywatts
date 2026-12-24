// SPDX-License-Identifier: Apache-2.0
import { err, ok, type ClockPort, type Result } from '$lib/shared-kernel/types';
import { sportId, type SportId } from '$lib/shared-kernel/sports';
import type { TrackLines, TrackStartReader } from '$lib/contexts/outdoor/domain/ports';
import type { HeatmapLineRepository, HeatmapOverviewRepository } from '../../../domain/ports';
import { ALL_SPORTS, isHeatmapSport } from '../../../domain/terrain/heatmap-lines';
import { GetHeatmapLines, type HeatmapLinesCompute } from './GetHeatmapLines';
import { BuildHeatmapOverview, type HeatmapOverviewCompute } from './GetHeatmapOverview';

/** What one refresh did: GPS sports seen, and maps it had to build (all sports is one more). */
export type HeatmapRefresh = Readonly<{ sports: number; built: number }>;

/**
 * Bring every sport's heatmap up to date in the background, so the page only reads.
 * The stored lines are read once, undecoded; each GPS sport's line index and overview are
 * rebuilt when their input changed and left alone when it did not. The all-sports ones are
 * kept current the same way whenever any GPS sport has tracks.
 */
export function RefreshHeatmaps(deps: {
	readTracks: () => Promise<readonly TrackLines[]>;
	cache: HeatmapLineRepository;
	compute: HeatmapLinesCompute;
	trackStarts: TrackStartReader;
	overviews: HeatmapOverviewRepository;
	computeOverview: HeatmapOverviewCompute;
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
		const lines = GetHeatmapLines({
			readTracks: async () => tracks,
			cache: deps.cache,
			compute: deps.compute,
			clock: deps.clock
		});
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
			const index = await lines(sport);
			if (!index.ok) return index;
			const small = await overview({ sport, tracks, starts: starts.value });
			if (!small.ok) return small;
			if (!index.value.cached || small.value.built) built++;
		}
		return ok({ sports: sports.length, built });
	};
}
