// SPDX-License-Identifier: Apache-2.0
import { err, ok, type ClockPort, type Result } from '$lib/shared-kernel/types';
import { getSport, sportId, type SportId } from '$lib/shared-kernel/sports';
import type { Track } from '$lib/contexts/outdoor/domain/ports';
import type { HeatmapLineRepository, HeatmapRepository } from '../../../domain/ports';
import { HEATMAP_RESOLUTIONS } from '../../../domain/terrain/heatmap';
import { GetHeatmap, type HeatmapCompute } from './GetHeatmap';
import { GetHeatmapLines, type HeatmapLinesCompute } from './GetHeatmapLines';

/** What one refresh did: GPS sports seen and cache entries it had to build. */
export type HeatmapRefresh = Readonly<{ sports: number; built: number }>;

/**
 * Bring every heatmap cache up to date in the background, so the page only reads.
 * Tracks are read once; for each GPS sport the cells at every resolution and the line
 * index are rebuilt when their input changed, and left alone when it did not.
 */
export function RefreshHeatmaps(deps: {
	readTracks: () => Promise<readonly Track[]>;
	cells: { cache: HeatmapRepository; compute: HeatmapCompute };
	lines: { cache: HeatmapLineRepository; compute: HeatmapLinesCompute };
	clock: ClockPort;
}) {
	return async (): Promise<Result<HeatmapRefresh>> => {
		let tracks: readonly Track[];
		try {
			tracks = await deps.readTracks();
		} catch (error) {
			return err(`Cannot read the saved tracks: ${String(error)}`);
		}
		const sports = [...new Set(tracks.map((track) => sportId(track.sport)))].filter(
			(sport): sport is SportId => {
				const found = getSport(sport);
				return found.ok && found.value.outdoorSensors.includes('gps');
			}
		);
		const readTracks = async () => tracks;
		const cells = GetHeatmap({ readTracks, ...deps.cells, clock: deps.clock });
		const lines = GetHeatmapLines({ readTracks, ...deps.lines, clock: deps.clock });
		let built = 0;
		for (const sport of sports) {
			for (const resolution of HEATMAP_RESOLUTIONS) {
				const result = await cells({ sport, resolution });
				if (!result.ok) return result;
				if (!result.value.cached) built++;
			}
			const result = await lines(sport);
			if (!result.ok) return result;
			if (!result.value.cached) built++;
		}
		return ok({ sports: sports.length, built });
	};
}
