// SPDX-License-Identifier: Apache-2.0
/**
 * @file Makes the map of all roads the athlete used, and gives it to the heatmap page.
 */

import { err, ok, type ClockPort, type Result } from '$lib/shared-kernel/types';
import type { SportId } from '$lib/shared-kernel/sports';
import type { TrackLines, TrackStartReader } from '$lib/contexts/outdoor/domain/ports';
import type { HeatmapOverviewRepository } from '../../../domain/ports';
import { heatmapInputHash, tracksOfSport } from '../../../domain/terrain/heatmap';
import {
	heatmapDetailId,
	heatmapOverviewId,
	type HeatmapMaps,
	type StoredHeatmapOverview
} from '../../../domain/terrain/heatmap-overview';

/** One track's stored lines with the month it was ridden in, or null without a usable date. */
export type DatedTrackLines = TrackLines & Readonly<{ month: number | null }>;

/** Off-thread build of the overview and its detail; injected so tests run the pure builder directly. */
export type HeatmapOverviewCompute = (input: {
	/** The sport. */
	sport: SportId;
	/** The lines with their months. */
	tracks: readonly DatedTrackLines[];
}) => Promise<Result<HeatmapMaps>>;

/** Bike computers without a clock count from 31 December 1989; nothing before 1990 is a date. */
const FIRST_DATE = Date.UTC(1990, 0, 2);
/** One day in milliseconds. */
const DAY_MS = 86_400_000;

/**
 * Year * 12 + month on the athlete's own clock, as the Activities calendar counts days. Null
 * for a start that cannot be real: missing, from a reset clock, or more than a day ahead.
 */
export function monthOfStart(startedAt: number | undefined, now: number): number | null {
	if (startedAt === undefined || !(startedAt >= FIRST_DATE && startedAt <= now + DAY_MS))
		return null;
	const date = new Date(startedAt);
	return date.getFullYear() * 12 + date.getMonth();
}

/**
 * Bring one sport's stored overview up to date. The input is hashed by track, fix count and
 * month, so an unchanged history neither decodes a line nor starts the worker. A sport
 * without tracks gets an honest empty overview.
 */
export function BuildHeatmapOverview(deps: {
	/** Where the maps are kept. */
	overviews: HeatmapOverviewRepository;
	/** Does the calculations. */
	compute: HeatmapOverviewCompute;
	/** The current time. */
	clock: ClockPort;
}) {
	return async (input: {
		sport: SportId;
		/** Tracks of any sport; the sport's own are picked here. */
		tracks: readonly TrackLines[];
		starts: ReadonlyMap<string, number>;
	}): Promise<Result<{ built: boolean }>> => {
		const { sport, starts } = input;
		const now = deps.clock.now();
		const tracks = tracksOfSport(input.tracks, sport)
			.map((track) => ({ ...track, month: monthOfStart(starts.get(track.id), now) }))
			// Oldest first: what counts as new road depends on what came before.
			.sort((a, b) => {
				if (a.month === null || b.month === null)
					return Number(a.month === null) - Number(b.month === null);
				return starts.get(a.id)! - starts.get(b.id)!;
			});
		const inputHash = heatmapInputHash(
			tracks.map((track) => ({ id: `${track.id}@${track.month ?? '-'}`, points: track.fixes }))
		);
		const current = await deps.overviews.has(sport, inputHash);
		if (!current.ok) return current;
		if (current.value) return ok({ built: false });
		let computed: Result<HeatmapMaps>;
		try {
			computed = await deps.compute({ sport, tracks });
		} catch (error) {
			return err(`The heatmap worker failed: ${String(error)}`);
		}
		if (!computed.ok) return computed;
		const { overview, details } = computed.value;
		const id = heatmapOverviewId(sport, inputHash);
		const saved = await deps.overviews.save(
			{ ...overview, id, builtAt: now },
			details.map((detail) => ({ ...detail, id: heatmapDetailId(id, detail.piece) }))
		);
		return saved.ok ? ok({ built: true }) : saved;
	};
}

/**
 * The heatmap page's first read: the stored overview at once, also while a refresh is
 * running, because `HeatmapRefreshed` brings the newer one. Only without a stored overview
 * does it wait for that refresh, and build one if there is still none.
 */
export function GetHeatmapOverview(deps: {
	/** Where the maps are kept. */
	overviews: HeatmapOverviewRepository;
	/** Settles when the refresh running now does. */
	settled: () => Promise<void>;
	/** Reads all saved lines. */
	readTracks: () => Promise<readonly TrackLines[]>;
	/** Tells when each ride began. */
	trackStarts: TrackStartReader;
	/** Makes a map when there is none. */
	build: ReturnType<typeof BuildHeatmapOverview>;
}) {
	return async (sport: SportId): Promise<Result<StoredHeatmapOverview>> => {
		const stored = await deps.overviews.latest(sport);
		if (!stored.ok) return stored;
		if (stored.value) return ok(stored.value);
		await deps.settled();
		const refreshed = await deps.overviews.latest(sport);
		if (!refreshed.ok) return refreshed;
		if (refreshed.value) return ok(refreshed.value);
		let tracks: readonly TrackLines[];
		try {
			tracks = await deps.readTracks();
		} catch (error) {
			return err(`Cannot read the saved tracks: ${String(error)}`);
		}
		const starts = await deps.trackStarts.starts();
		if (!starts.ok) return starts;
		const built = await deps.build({ sport, tracks, starts: starts.value });
		if (!built.ok) return built;
		const fresh = await deps.overviews.latest(sport);
		if (!fresh.ok) return fresh;
		return fresh.value ? ok(fresh.value) : err('The heatmap overview was not stored.');
	};
}
