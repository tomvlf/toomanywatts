// SPDX-License-Identifier: Apache-2.0
import { err, ok, type ID, type Result } from '$lib/shared-kernel/types';
import type { TrackRepository } from '$lib/contexts/outdoor/domain/ports';
import type {
	NamedClimbAttemptRepository,
	NamedClimbCatalogPort,
	NamedClimbCatalogEntry
} from '../../domain/ports';
import type { StoredNamedClimbAttempt } from '../../domain/terrain/namedRows';

/** One ride over a named climb, with where on the track it ran. */
export type NamedClimbAttemptDto = Readonly<{
	id: ID;
	trackId: ID;
	dateMs: number;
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

/** What the named-climb pages read: the catalog, the stored attempts and the tracks. */
export type NamedClimbDependencies = Readonly<{
	catalog: NamedClimbCatalogPort;
	attempts: NamedClimbAttemptRepository;
	tracks: TrackRepository;
}>;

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
	(deps: NamedClimbDependencies) =>
	async (): Promise<Result<readonly NamedClimbSummaryDto[]>> => {
		try {
			const catalog = await deps.catalog.list();
			if (!catalog.ok) return catalog;
			const attempts = await deps.attempts.list();
			const summaries: NamedClimbSummaryDto[] = [];
			for (const entry of catalog.value) {
				const rides = attempts.filter((attempt) => attempt.namedClimbId === entry.id);
				let lastRiddenMs: number | null = null;
				for (const ride of rides) {
					const track = await deps.tracks.get(ride.trackId);
					if (track && (!lastRiddenMs || track.startedAt > lastRiddenMs))
						lastRiddenMs = track.startedAt;
				}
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

/** One catalog climb and all of its stored passes, in ride order. */
export const getNamedClimb =
	(deps: NamedClimbDependencies) =>
	async (id: ID): Promise<Result<NamedClimbDetailDto | null>> => {
		const catalog = await deps.catalog.list();
		if (!catalog.ok) return catalog;
		const entry = catalog.value.find((item) => item.id === id);
		if (!entry) return ok(null);
		const attempts = await deps.attempts.list();
		const rides = attempts
			.filter((attempt) => attempt.namedClimbId === id)
			.sort((a, b) => a.trackId.localeCompare(b.trackId));
		const details: NamedClimbAttemptDto[] = [];
		for (const ride of rides) {
			const track = await deps.tracks.get(ride.trackId);
			details.push({
				id: ride.id,
				trackId: ride.trackId,
				dateMs: track?.startedAt ?? 0,
				startIdx: ride.startIdx,
				endIdx: ride.endIdx,
				distanceM: ride.distanceM,
				riseM: ride.riseM,
				elapsedMs: ride.elapsedMs,
				coverage: ride.coverage,
				joinedM: ride.joinedM ?? 0
			});
		}
		details.sort((a, b) => b.dateMs - a.dateMs);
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
				lastRiddenMs: details.length ? details[0].dateMs : null
			},
			attempts: details
		});
	};
