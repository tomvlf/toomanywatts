// SPDX-License-Identifier: Apache-2.0
import { err, ok, type Result } from '$lib/shared-kernel/types';
import type { ClockPort } from '$lib/shared-kernel/types';
import { sportId, type SportId } from '$lib/shared-kernel/sports';
import type { TrackLines } from '$lib/contexts/outdoor/domain/ports';
import type { HeatmapLineRepository } from '../../../domain/ports';
import { heatmapInputHash } from '../../../domain/terrain/heatmap';
import {
	ALL_SPORTS,
	isHeatmapSport,
	HEATMAP_LINES_VERSION,
	heatmapLinesCacheId,
	lineIndexBounds,
	type HeatmapLineIndex
} from '../../../domain/terrain/heatmap-lines';
import type { HeatmapLines } from '../../dto';

/**
 * Off-thread line index build from the stored lines, decoded only there; injected so
 * tests run the pure builder directly.
 */
export type HeatmapLinesCompute = (input: {
	sport: SportId;
	tracks: readonly TrackLines[];
}) => Promise<Result<HeatmapLineIndex>>;

/**
 * Read one sport's line heatmap index, or every GPS sport's under `ALL_SPORTS` (sports
 * the registry does not know are left out). Saved tracks are hashed by id and stored fix count
 * like the heat cells, so an unchanged input is served from the device-local cache
 * without decoding a line or starting the worker. No tracks is an honest empty index, and
 * a capped build says so.
 */
export function GetHeatmapLines(deps: {
	readTracks: () => Promise<readonly TrackLines[]>;
	cache: HeatmapLineRepository;
	compute: HeatmapLinesCompute;
	clock: ClockPort;
}) {
	return async (sport: SportId): Promise<Result<HeatmapLines>> => {
		let tracks: readonly TrackLines[];
		try {
			tracks = (await deps.readTracks()).filter((track) =>
				sport === ALL_SPORTS ? isHeatmapSport(sportId(track.sport)) : sportId(track.sport) === sport
			);
		} catch (error) {
			return err(`Cannot read the saved tracks: ${String(error)}`);
		}
		const inputHash = heatmapInputHash(
			tracks.map((track) => ({ id: track.id, points: track.fixes }))
		);
		let cached;
		try {
			cached = await deps.cache.get(sport, inputHash);
		} catch (error) {
			return err(`Cannot read the cached heatmap: ${String(error)}`);
		}
		if (!cached.ok) return cached;
		if (cached.value) {
			const { bands, fixes, capped } = cached.value;
			const index = { sport, bands, fixes, capped };
			return ok({ sport, index, bounds: lineIndexBounds(index), cached: true });
		}
		let computed: Result<HeatmapLineIndex>;
		try {
			computed = await deps.compute({ sport, tracks });
		} catch (error) {
			return err(`The heatmap worker failed: ${String(error)}`);
		}
		if (!computed.ok) return computed;
		const saved = await deps.cache.save({
			...computed.value,
			id: heatmapLinesCacheId(sport, inputHash),
			version: HEATMAP_LINES_VERSION,
			inputHash,
			builtAt: deps.clock.now()
		});
		if (!saved.ok) return saved;
		return ok({
			sport,
			index: computed.value,
			bounds: lineIndexBounds(computed.value),
			cached: false
		});
	};
}

/**
 * The tile renderer's read: one sport's newest cached index at once, without reading a
 * track. Only an empty cache builds here, through `build`.
 */
export function ShowHeatmapLines(deps: {
	cache: HeatmapLineRepository;
	build: ReturnType<typeof GetHeatmapLines>;
}) {
	return async (sport: SportId): Promise<Result<HeatmapLines>> => {
		let latest;
		try {
			latest = await deps.cache.latest(sport);
		} catch (error) {
			return err(`Cannot read the cached heatmap: ${String(error)}`);
		}
		if (!latest.ok) return latest;
		if (!latest.value) return deps.build(sport);
		const { bands, fixes, capped } = latest.value;
		const index = { sport, bands, fixes, capped };
		return ok({ sport, index, bounds: lineIndexBounds(index), cached: true });
	};
}

/**
 * Drop every cached line index and build this sport's again. Derived data, so no
 * confirmation is needed; other sports rebuild in the background refresh.
 */
export function RebuildHeatmapLines(deps: {
	cache: HeatmapLineRepository;
	build: ReturnType<typeof GetHeatmapLines>;
}) {
	return async (sport: SportId): Promise<Result<HeatmapLines>> => {
		const cleared = await deps.cache.clear();
		if (!cleared.ok) return cleared;
		return deps.build(sport);
	};
}
