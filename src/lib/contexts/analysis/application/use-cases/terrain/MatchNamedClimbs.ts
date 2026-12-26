// SPDX-License-Identifier: Apache-2.0
/**
 * @file Finds out which known climbs were ridden on one GPS track.
 */

import { err, ok, type ID, type Result } from '$lib/shared-kernel/types';
import type { Track } from '$lib/contexts/outdoor/domain/ports';
import type {
	NamedClimbAttemptRepository,
	NamedClimbCatalogPort,
	NamedClimbCatalogEntry,
	NamedClimbMatchCompute
} from '../../../domain/ports';
import type { StoredNamedClimbAttempt } from '../../../domain/terrain/namedRows';
import { namedCatalogBBox } from '../../../domain/terrain/namedCatalog';
import { climbsNearRide } from '../../../domain/terrain/namedClimbs';
import { flattenTrack } from './AnalyzeTrackTerrain';

/** Match one saved track against same-origin catalog geometry and replace its named attempts. */
export function MatchNamedClimbs(deps: {
	/** Reads one GPS track. */
	readTrack: (id: ID) => Promise<Track | undefined>;
	/** The list of known climbs. */
	catalog: NamedClimbCatalogPort;
	/** Where the rides over known climbs are kept. */
	attempts: NamedClimbAttemptRepository;
	/** Does the calculations. */
	compute: NamedClimbMatchCompute;
}) {
	return async (trackId: ID): Promise<Result<'analyzed' | 'deferred' | 'missing'>> => {
		let track: Track | undefined;
		try {
			track = await deps.readTrack(trackId);
		} catch (error) {
			return err(`Cannot read the saved track: ${String(error)}`);
		}
		if (!track) return ok('missing');
		if (track.status !== 'saved') return ok('deferred');

		const points = flattenTrack(track);
		const box = namedCatalogBBox(
			points.filter((point): point is (typeof points)[number] & object => point != null)
		);
		if (!box) {
			const replaced = await deps.attempts.replaceForTrack(trackId, []);
			return replaced.ok ? ok('analyzed') : replaced;
		}
		const catalog = await deps.catalog.forTrack(box);
		if (!catalog.ok) return catalog;

		// A pack covers a country: most rides pass near none of its climbs, and need no worker.
		const near = climbsNearRide(points, catalog.value);
		const entries = new Map<string, NamedClimbCatalogEntry>();
		for (const entry of near) entries.set(entry.id, entry);
		const matched = near.length ? await deps.compute(points, near) : ok([]);
		if (!matched.ok) return matched;

		const rows: StoredNamedClimbAttempt[] = matched.value.flatMap((attempt) => {
			const entry = entries.get(attempt.namedClimbId);
			if (!entry) return [];
			const from = points[attempt.startIdx];
			const to = points[attempt.endIdx];
			const elapsedMs =
				from && to && Number.isFinite(from.at) && Number.isFinite(to.at) && to.at > from.at
					? to.at - from.at
					: null;
			return [
				{
					id: `${trackId}:${attempt.namedClimbId}:${attempt.startIdx}-${attempt.endIdx}`,
					trackId,
					namedClimbId: attempt.namedClimbId,
					name: entry.name,
					aliases: entry.aliases,
					variant: entry.variant ?? null,
					country: entry.country,
					licence: entry.licence,
					startIdx: attempt.startIdx,
					endIdx: attempt.endIdx,
					distanceM: attempt.distanceM,
					riseM: attempt.riseM,
					elapsedMs,
					coverage: attempt.coverage,
					joinedM: attempt.joinedM
				}
			];
		});
		const replaced = await deps.attempts.replaceForTrack(trackId, rows);
		return replaced.ok ? ok('analyzed') : replaced;
	};
}
