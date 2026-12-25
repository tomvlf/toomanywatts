// SPDX-License-Identifier: Apache-2.0
import { err, ok, type ID, type Result } from '$lib/shared-kernel/types';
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
	id: ID;
	trackId: ID;
	/** The activity it was ridden in; null when only the track is left. */
	activityId: ID | null;
	/** When the ride started; null when its track is gone or never had a start time. */
	dateMs: number | null;
	startIdx: number;
	endIdx: number;
	distanceM: number;
	riseM: number | null;
	elapsedMs: number | null;
	coverage: number;
	/** Metres above the foot where the ride joined; 0 for a full ascent from the foot. */
	joinedM: number;
}>;

/** A named climb from the catalog, as the overview lists it. */
export type NamedClimbSummaryDto = Readonly<{
	id: ID;
	name: string;
	aliases: readonly string[];
	variant: string | null;
	country: string;
	licence: NamedClimbCatalogEntry['licence'];
	/** Named by the athlete on this device: its length is measured, not published. */
	own: boolean;
	published: NamedClimbCatalogEntry['published'];
	lengthM: number;
	timesRidden: number;
	bestTimeMs: number | null;
	lastRiddenMs: number | null;
}>;

/** One named climb with every attempt the athlete rode on it. */
export type NamedClimbDetailDto = Readonly<{
	catalog: NamedClimbSummaryDto;
	attempts: readonly NamedClimbAttemptDto[];
}>;

/**
 * What the named-climb pages read: the catalog, the stored attempts and the rides' start
 * times. A track missing from `trackStarts` (an older row) is read whole from `tracks`.
 */
export type NamedClimbDependencies = Readonly<{
	catalog: NamedClimbCatalogPort;
	attempts: NamedClimbAttemptRepository;
	trackStarts: TrackStartReader;
	tracks: TrackRepository;
}>;

/** One named climb's page also reads which activity each track belongs to. */
export type NamedClimbDetailDependencies = NamedClimbDependencies &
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

const best = (rows: readonly StoredNamedClimbAttempt[]) => {
	const values = timed(rows);
	return values.length ? Math.min(...values) : null;
};

/** Catalog and attempt summary: no catalog entry is invented when the pack is unavailable. */
export const getNamedClimbs =
	(deps: NamedClimbDependencies) => async (): Promise<Result<readonly NamedClimbSummaryDto[]>> => {
		try {
			const catalog = await deps.catalog.list();
			if (!catalog.ok) return catalog;
			const attempts = await deps.attempts.list();
			const dates = await rideDates(
				deps,
				attempts.map((attempt) => attempt.trackId)
			);
			if (!dates.ok) return dates;
			const summaries: NamedClimbSummaryDto[] = [];
			for (const entry of catalog.value) {
				const rides = attempts.filter((attempt) => attempt.namedClimbId === entry.id);
				const lastRiddenMs = latest(rides.map((ride) => dates.value.get(ride.trackId) ?? null));
				summaries.push({
					id: entry.id,
					name: entry.name,
					aliases: entry.aliases,
					variant: entry.variant ?? null,
					country: entry.country,
					licence: entry.licence,
					own: entry.source === 'athlete',
					published: entry.published,
					lengthM: entry.lengthM,
					timesRidden: rides.length,
					bestTimeMs: best(rides),
					lastRiddenMs
				});
			}
			summaries.sort((a, b) => a.name.localeCompare(b.name));
			return ok(summaries);
		} catch (error) {
			return err(`Cannot read named climbs: ${String(error)}`);
		}
	};

/** One catalog climb and all of its stored passes, newest first and undated ones last. */
export const getNamedClimb =
	(deps: NamedClimbDetailDependencies) =>
	async (id: ID): Promise<Result<NamedClimbDetailDto | null>> => {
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
	};
