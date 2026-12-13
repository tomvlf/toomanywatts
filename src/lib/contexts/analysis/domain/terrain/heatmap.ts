// SPDX-License-Identifier: Apache-2.0
import { getSport, type SportId, type SportRegistry } from '$lib/shared-kernel/sports';
import { err, ok, type Result } from '$lib/shared-kernel/types';
import type { ID } from '$lib/shared-kernel/types';
import type { LatLng } from '$lib/shared-kernel/value-objects';

/** One GPS fix offered to the heatmap; the speed measurement can be independently absent. */
export type HeatPoint = Readonly<LatLng & { speedMps: number | null }>;

/**
 * Aggregation cell sizes in degrees of latitude, coarsest first. East-west cells stretch
 * with the cosine of the latitude like the terrain grid does; the key stays plain degrees.
 */
export const HEATMAP_RESOLUTIONS = [0.04, 0.02, 0.01] as const;
export type HeatmapResolution = (typeof HEATMAP_RESOLUTIONS)[number];

/** Geographic edges of one cell, so the map can place and size it without recomputing. */
export type CellBounds = Readonly<{ south: number; west: number; north: number; east: number }>;

/** One aggregation cell: every fix that fell inside its square, counted and averaged. */
export type HeatCell = Readonly<{
	/** Quantized "latCell:lngCell" at the aggregation resolution; stable across runs. */
	gridKey: string;
	/** GPS fixes inside this cell. Density measures samples, not unique trips or distance. */
	count: number;
	/** Mean of the fixes' measured speeds; null when no fix carried one, never zero-filled. */
	avgSpeed: number | null;
	bounds: CellBounds;
}>;

/** Everything one aggregation produced before it is cached or handed to the UI. */
export type HeatmapResult = Readonly<{
	/** Deterministic order: sorted by grid key. */
	cells: readonly HeatCell[];
	/** Fixes counted into cells before the cap stopped the aggregation. */
	total: number;
	/** True when the cap stopped aggregation: the cells cover only the earliest fixes. */
	capped: boolean;
}>;

/** Mirrors the terrain analysis ceiling: one heatmap aggregates at most this many fixes. */
export const MAX_HEATMAP_POINTS = 5_000_000;

/** A sport and cell size identify one heatmap selection; the input hash completes the cache key. */
export type HeatmapSelection = Readonly<{ sport: SportId; resolution: HeatmapResolution }>;

/** One cached heatmap. `builtAt` is the caller's clock reading, so the domain stays pure. */
export type StoredHeatmap = Readonly<{
	/** `${resolution}:${sport}:${inputHash}`; one live entry per selection. */
	id: string;
	sport: SportId;
	resolution: HeatmapResolution;
	inputHash: string;
	cells: readonly HeatCell[];
	total: number;
	capped: boolean;
	builtAt: number;
}>;

/** The track set one aggregate covers: an id plus its fix count, gaps not included. */
export type HeatmapInputTrack = Readonly<{ id: ID; points: number }>;

const FNV_OFFSET = 0x811c9dc5;
const FNV_PRIME = 0x01000193;

/**
 * FNV-1a over the sorted "id:points" pairs: a new track or any changed point count makes
 * the stored cells stale. Order does not matter, so reads are stable across stores.
 */
export function heatmapInputHash(tracks: readonly HeatmapInputTrack[]): string {
	let hash = FNV_OFFSET;
	const input = [...tracks]
		.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
		.map((track) => `${track.id}:${track.points}`)
		.join('|');
	for (let i = 0; i < input.length; i++) {
		hash ^= input.charCodeAt(i);
		hash = Math.imul(hash, FNV_PRIME) >>> 0;
	}
	return hash.toString(16).padStart(8, '0');
}

/** The cache id of a selection plus input hash; also the store's primary key. */
export function heatmapCacheId(selection: HeatmapSelection, inputHash: string): string {
	return `${selection.resolution}:${selection.sport}:${inputHash}`;
}

type CellState = { count: number; speedSum: number; speeds: number };

/**
 * Incremental, pure aggregation: the worker feeds fix batches as they arrive, holding only
 * the visited cells and running sums, never the point stream. Non-finite coordinates are
 * gaps, not zeros: they contribute to no cell and are not counted.
 */
export type HeatmapAggregate = {
	add(points: readonly HeatPoint[]): void;
	finish(): Result<HeatmapResult>;
};

/**
 * Start aggregating fixes of one sport into cells of one resolution. Unknown sports are
 * rejected; sports without GPS have no heatmap, which is reported rather than faked.
 */
export function createHeatmapAggregate(input: {
	sport: SportId;
	resolution: HeatmapResolution;
	registry?: SportRegistry;
}): Result<HeatmapAggregate> {
	const found = getSport(input.sport, input.registry);
	if (!found.ok) return found;
	if (!found.value.outdoorSensors.includes('gps')) {
		return err('This sport does not support GPS.');
	}
	const cells = new Map<string, CellState>();
	let total = 0;
	let capped = false;
	const add = (points: readonly HeatPoint[]): void => {
		for (const point of points) {
			if (capped) return;
			if (!Number.isFinite(point.lat) || !Number.isFinite(point.lng)) continue;
			if (total >= MAX_HEATMAP_POINTS) {
				capped = true;
				return;
			}
			const latCell = Math.floor(point.lat / input.resolution);
			const lngCell = Math.floor(point.lng / input.resolution);
			const gridKey = `${latCell}:${lngCell}`;
			const cell = cells.get(gridKey) ?? { count: 0, speedSum: 0, speeds: 0 };
			cell.count += 1;
			if (point.speedMps != null) {
				cell.speedSum += point.speedMps;
				cell.speeds += 1;
			}
			cells.set(gridKey, cell);
			total += 1;
		}
	};
	const finish = (): Result<HeatmapResult> =>
		ok({
			cells: [...cells.entries()]
				.map(([gridKey, cell]) => {
					const latCell = Number(gridKey.slice(0, gridKey.indexOf(':')));
					const lngCell = Number(gridKey.slice(gridKey.indexOf(':') + 1));
					return {
						gridKey,
						count: cell.count,
						avgSpeed: cell.speeds ? cell.speedSum / cell.speeds : null,
						bounds: {
							south: latCell * input.resolution,
							north: (latCell + 1) * input.resolution,
							west: lngCell * input.resolution,
							east: (lngCell + 1) * input.resolution
						}
					};
				})
				.sort((a, b) => (a.gridKey < b.gridKey ? -1 : a.gridKey > b.gridKey ? 1 : 0)),
			total,
			capped
		});
	return ok({ add, finish });
}

/** One-shot aggregation of a complete point stream; the worker uses the incremental form. */
export function aggregateHeatmap(
	input: { sport: SportId; resolution: HeatmapResolution; registry?: SportRegistry },
	points: readonly HeatPoint[]
): Result<HeatmapResult> {
	const aggregate = createHeatmapAggregate(input);
	if (!aggregate.ok) return aggregate;
	aggregate.value.add(points);
	return aggregate.value.finish();
}

/**
 * Messages the main thread sends the terrain worker while building one heat-cell map.
 * Data-only and structured-clonable: the worker receives clones, never functions.
 * `cells-end` is the single reply point and carries the whole Result.
 */
export type HeatmapBuildRequest =
	| Readonly<{ kind: 'cells-begin'; sport: SportId; resolution: HeatmapResolution }>
	| Readonly<{ kind: 'cells-add'; points: readonly HeatPoint[] }>
	| Readonly<{ kind: 'cells-end' }>;
