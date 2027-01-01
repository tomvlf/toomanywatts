// SPDX-License-Identifier: Apache-2.0
/**
 * @file Shows one known climb with every ride the athlete made on it.
 */

import { attempt, ok, type ID, type Result } from '$lib/shared-kernel/types';
import type { TrackRepository, TrackStartReader } from '$lib/contexts/outdoor/domain/ports';
import type {
	NamedClimbAttemptRepository,
	NamedClimbCatalogPort,
	NamedClimbCatalogEntry,
	RecordingRepository
} from '../../domain/ports';
import type { StoredNamedClimbAttempt } from '../../domain/terrain/namedRows';

/** One ride over a named climb, with where on the track it ran. */
export type NamedClimbAttemptDto = Readonly<{
	/** The unique name of this ride over the climb. */
	id: ID;
	/** The GPS track. */
	trackId: ID;
	/** The activity it was ridden in; null when only the track is left. */
	activityId: ID | null;
	/** When the ride started; null when its track is gone or never had a start time. */
	dateMs: number | null;
	/** The first point of the climb on the track. */
	startIdx: number;
	/** The last point of the climb on the track. */
	endIdx: number;
	/** The distance ridden, in metres. */
	distanceM: number;
	/** Metres climbed; null when unknown. */
	riseM: number | null;
	/** How long it took, in milliseconds; null when unknown. */
	elapsedMs: number | null;
	/** Which part of the climb was ridden, from 0 to 1. */
	coverage: number;
	/** Metres above the foot where the ride joined; 0 for a full ascent from the foot. */
	joinedM: number;
}>;

/** A named climb from the catalog, with what the athlete's rides add to it. */
export type NamedClimbSummaryDto = Readonly<{
	/** The unique name of the climb. */
	id: ID;
	/** The name on screen. */
	name: string;
	/** Other names for the same climb. */
	aliases: readonly string[];
	/** Which side of the climb it is; null when there is one side. */
	variant: string | null;
	/** The country. */
	country: string;
	/** Who published the climb, and what may be done with it. */
	licence: NamedClimbCatalogEntry['licence'];
	/** Named by the athlete on this device: its length is measured, not published. */
	own: boolean;
	/** The published numbers of the climb. */
	published: NamedClimbCatalogEntry['published'];
	/** Its length, in metres. */
	lengthM: number;
	/** How many times it was ridden. */
	timesRidden: number;
	/** The best time, in milliseconds; null when unknown. */
	bestTimeMs: number | null;
	/** The last ride, in Unix milliseconds; null when unknown. */
	lastRiddenMs: number | null;
}>;

/** One named climb with every attempt the athlete rode on it. */
export type NamedClimbDetailDto = Readonly<{
	/** The climb. */
	catalog: NamedClimbSummaryDto;
	/** Every ride on it. */
	attempts: readonly NamedClimbAttemptDto[];
}>;

/**
 * What the named-climb pages read: the catalog, the stored attempts and the rides' start
 * times. A track missing from `trackStarts` (an older row) is read whole from `tracks`.
 */
export type NamedClimbDependencies = Readonly<{
	/** The list of known climbs. */
	catalog: NamedClimbCatalogPort;
	/** Where the rides over known climbs are kept. */
	attempts: NamedClimbAttemptRepository;
	/** Tells when each ride began. */
	trackStarts: TrackStartReader;
	/** Where the GPS tracks are kept. */
	tracks: TrackRepository;
}>;

/** One named climb's page also reads which activity each track belongs to. */
export type NamedClimbDetailDependencies = NamedClimbDependencies &
	/** The recorded activities. */
	Readonly<{ recordings: Pick<RecordingRepository, 'summaries'> }>;

/**
 * The start of every given track, from one read of the start times; only a track missing
 * there is read whole. A track that is gone, or has no start, has a null date.
 */
async function rideDates(
	deps: NamedClimbDependencies,
	trackIds: readonly ID[]
): Promise<Result<ReadonlyMap<ID, number | null>>> {
	const starts = await deps.trackStarts.starts();
	if (!starts.ok) return starts;
	const dates = new Map<ID, number | null>();
	for (const id of new Set(trackIds)) {
		const start = starts.value.get(id) ?? (await deps.tracks.get(id))?.startedAt;
		dates.set(id, start != null && start > 0 ? start : null);
	}
	return ok(dates);
}

/** The latest known date, or null when none is known. */
const latest = (dates: readonly (number | null)[]) => {
	const known = dates.filter((date): date is number => date !== null);
	return known.length ? Math.max(...known) : null;
};

/** Sort order for dates: newest first, and an unknown date after every known one. */
const newestFirst = (a: number | null, b: number | null) =>
	a === b ? 0 : a === null ? 1 : b === null ? -1 : b - a;

/** Only full ascents from the foot have comparable times; a late join is shorter. */
const timed = (rows: readonly StoredNamedClimbAttempt[]) =>
	rows
		.filter((row) => !row.joinedM)
		.map((row) => row.elapsedMs)
		.filter((value): value is number => value != null);

/** The shortest time from foot to top; null when there is none. */
const best = (rows: readonly StoredNamedClimbAttempt[]) => {
	const values = timed(rows);
	return values.length ? Math.min(...values) : null;
};

/** One catalog climb and all of its stored passes, newest first and undated ones last. */
export const getNamedClimb =
	(deps: NamedClimbDetailDependencies) =>
	(id: ID): Promise<Result<NamedClimbDetailDto | null>> =>
		attempt('Cannot read this climb', async () => {
			const catalog = await deps.catalog.list();
			if (!catalog.ok) return catalog;
			const entry = catalog.value.find((item) => item.id === id);
			if (!entry) return ok(null);
			const attempts = await deps.attempts.list();
			const rides = attempts
				.filter((attempt) => attempt.namedClimbId === id)
				.sort((a, b) => a.trackId.localeCompare(b.trackId));
			const dates = await rideDates(
				deps,
				rides.map((ride) => ride.trackId)
			);
			if (!dates.ok) return dates;
			const activities = new Map(
				(await deps.recordings.summaries()).flatMap((row) =>
					row.trackId ? [[row.trackId, row.id] as const] : []
				)
			);
			const details: NamedClimbAttemptDto[] = rides.map((ride) => ({
				id: ride.id,
				trackId: ride.trackId,
				activityId: activities.get(ride.trackId) ?? null,
				dateMs: dates.value.get(ride.trackId) ?? null,
				startIdx: ride.startIdx,
				endIdx: ride.endIdx,
				distanceM: ride.distanceM,
				riseM: ride.riseM,
				elapsedMs: ride.elapsedMs,
				coverage: ride.coverage,
				// Rows stored before late joins existed are full ascents from the foot.
				joinedM: ride.joinedM ?? 0
			}));
			details.sort((a, b) => newestFirst(a.dateMs, b.dateMs));
			return ok({
				catalog: {
					id: entry.id,
					name: entry.name,
					aliases: entry.aliases,
					variant: entry.variant ?? null,
					country: entry.country,
					licence: entry.licence,
					own: entry.source === 'athlete',
					published: entry.published,
					lengthM: entry.lengthM,
					timesRidden: details.length,
					bestTimeMs: best(rides),
					lastRiddenMs: latest(details.map((detail) => detail.dateMs))
				},
				attempts: details
			});
		});
