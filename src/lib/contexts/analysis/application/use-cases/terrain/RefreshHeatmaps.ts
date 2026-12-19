// SPDX-License-Identifier: Apache-2.0
import { err, ok, type ClockPort, type Result } from '$lib/shared-kernel/types';
import { sportId, type SportId } from '$lib/shared-kernel/sports';
import type { TrackLines } from '$lib/contexts/outdoor/domain/ports';
import type { HeatmapLineRepository } from '../../../domain/ports';
import { ALL_SPORTS, isHeatmapSport } from '../../../domain/terrain/heatmap-lines';
import { GetHeatmapLines, type HeatmapLinesCompute } from './GetHeatmapLines';

/** What one refresh did: GPS sports seen and line indexes it had to build. */
export type HeatmapRefresh = Readonly<{ sports: number; built: number }>;

/**
 * Bring every sport's heatmap up to date in the background, so the page only reads.
 * The stored lines are read once, undecoded; each GPS sport's line index is rebuilt when
 * its input changed and left alone when it did not. The all-sports index is kept current
 * the same way whenever any GPS sport has tracks.
 */
export function RefreshHeatmaps(deps: {
	readTracks: () => Promise<readonly TrackLines[]>;
	cache: HeatmapLineRepository;
	compute: HeatmapLinesCompute;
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
		let built = 0;
		for (const sport of sports.length ? [...sports, ALL_SPORTS] : []) {
			const result = await lines(sport);
			if (!result.ok) return result;
			if (!result.value.cached) built++;
		}
		return ok({ sports: sports.length, built });
	};
}
