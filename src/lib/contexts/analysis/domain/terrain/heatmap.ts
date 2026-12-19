// SPDX-License-Identifier: Apache-2.0
import type { SportId } from '$lib/shared-kernel/sports';
import type { ID } from '$lib/shared-kernel/types';

/*
 * Heat cells: the cache rows of the earlier cell heatmap. The page now draws line tiles
 * (heatmap-lines.ts, heatmap-tiles.ts); the cell store stays until a migration removes it,
 * and recalculation still clears it. The input hash and fix cap are shared with the lines.
 */

/**
 * Aggregation cell sizes in degrees of latitude, coarsest first. East-west cells stretch
 * with the cosine of the latitude like the terrain grid does; the key stays plain degrees.
 */
export const HEATMAP_RESOLUTIONS = [0.04, 0.02, 0.01] as const;
/** One of the heatmap cell sizes, in degrees. */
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
