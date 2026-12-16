// SPDX-License-Identifier: Apache-2.0
import { err, ok, type Result } from '$lib/shared-kernel/types';
import type { ClockPort } from '$lib/shared-kernel/types';
import { sportId, type SportId } from '$lib/shared-kernel/sports';
import type { Track } from '$lib/contexts/outdoor/domain/ports';
import type { HeatmapRepository } from '../../../domain/ports';
import type { HeatmapResult, HeatmapSelection } from '../../../domain/terrain/heatmap';
import { heatmapCacheId, heatmapInputHash } from '../../../domain/terrain/heatmap';
import type { HeatmapCells } from '../../dto';

/** Off-thread heat-cell aggregation; injected so tests run the pure domain function directly. */
export type HeatmapCompute = (input: {
	sport: SportId;
	resolution: HeatmapSelection['resolution'];
	tracks: readonly Track[];
}) => Promise<Result<HeatmapResult>>;

/** Fix count of one track: every measured fix of every segment, gaps not included. */
function trackPoints(track: Track): number {
	return track.segments.reduce((sum, segment) => sum + segment.points.length, 0);
}

/**
 * Read one sport's heat cells at one resolution. Saved tracks are read once, hashed by
 * id and fix count, and an unchanged input is served from the local cache without
 * starting the worker. An empty track set is an honest empty heatmap, never an error,
 * and a capped aggregation says so instead of posing as complete.
 */
export function GetHeatmap(deps: {
	readTracks: () => Promise<readonly Track[]>;
	cache: HeatmapRepository;
	compute: HeatmapCompute;
	clock: ClockPort;
}) {
	return async (selection: HeatmapSelection): Promise<Result<HeatmapCells>> => {
		let tracks: readonly Track[];
		try {
			tracks = (await deps.readTracks()).filter(
				(track) => sportId(track.sport) === selection.sport
			);
		} catch (error) {
			return err(`Cannot read the saved tracks: ${String(error)}`);
		}
		const inputHash = heatmapInputHash(
			tracks.map((track) => ({ id: track.id, points: trackPoints(track) }))
		);
		let cached;
		try {
			cached = await deps.cache.get(selection, inputHash);
		} catch (error) {
			return err(`Cannot read the cached heatmap: ${String(error)}`);
		}
		if (!cached.ok) return cached;
		if (cached.value) {
			const { cells, total, capped } = cached.value;
			return ok({
				sport: selection.sport,
				resolution: selection.resolution,
				cells,
				totalPoints: total,
				capped,
				cached: true
			});
		}
		let computed: Result<HeatmapResult>;
		try {
			computed = await deps.compute({
				sport: selection.sport,
				resolution: selection.resolution,
				tracks
			});
		} catch (error) {
			return err(`The terrain worker failed: ${String(error)}`);
		}
		if (!computed.ok) return computed;
		const { cells, total, capped } = computed.value;
		const saved = await deps.cache.save({
			id: heatmapCacheId(selection, inputHash),
			sport: selection.sport,
			resolution: selection.resolution,
			inputHash,
			cells,
			total,
			capped,
			builtAt: deps.clock.now()
		});
		if (!saved.ok) return saved;
		return ok({
			sport: selection.sport,
			resolution: selection.resolution,
			cells,
			totalPoints: total,
			capped,
			cached: false
		});
	};
}

/**
 * Drop every cached heat-cell selection and rebuild the requested one. Derived data,
 * so no confirmation is needed; the other selections rebuild on their next visit.
 */
export function RebuildHeatmap(deps: {
	cache: HeatmapRepository;
	build: ReturnType<typeof GetHeatmap>;
}) {
	return async (selection: HeatmapSelection): Promise<Result<HeatmapCells>> => {
		const cleared = await deps.cache.clear();
		if (!cleared.ok) return cleared;
		return deps.build(selection);
	};
}

/**
 * The heatmap page's read: the selection's newest cached cells straight away, without
 * reading or hashing a single track. The background refresh keeps that entry current
 * after imports and saved rides; only an empty cache builds here, through `build`.
 */
export function ShowHeatmap(deps: {
	cache: HeatmapRepository;
	build: ReturnType<typeof GetHeatmap>;
}) {
	return async (selection: HeatmapSelection): Promise<Result<HeatmapCells>> => {
		let latest;
		try {
			latest = await deps.cache.latest(selection);
		} catch (error) {
			return err(`Cannot read the cached heatmap: ${String(error)}`);
		}
		if (!latest.ok) return latest;
		if (!latest.value) return deps.build(selection);
		const { cells, total, capped } = latest.value;
		return ok({
			sport: selection.sport,
			resolution: selection.resolution,
			cells,
			totalPoints: total,
			capped,
			cached: true
		});
	};
}
