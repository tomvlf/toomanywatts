// SPDX-License-Identifier: Apache-2.0
/**
 * @file Adds the climbs the athlete named to the list of known climbs.
 */

import { err, ok, type Result } from '$lib/shared-kernel/types';
import type {
	AthleteClimbRepository,
	AthleteNamedClimb,
	NamedClimbCatalogEntry,
	NamedClimbCatalogPort
} from '../../domain/ports';
import { athleteCatalogEntry } from '../../domain/terrain/athleteClimbs';

/**
 * The shipped catalog plus the climbs the athlete named on this device, so one named
 * job matches both. Athlete entries are rebuilt only when a name or path changes, so
 * the worker, which syncs by entry identity, resends only what changed. A pack that
 * is unavailable offline stays an error: the job retries instead of storing a partial
 * result that would drop catalog passes.
 */
export function withAthleteClimbs(
	catalog: NamedClimbCatalogPort,
	athleteClimbs: AthleteClimbRepository
): NamedClimbCatalogPort {
	const built = new Map<
		string,
		Readonly<{ from: AthleteNamedClimb; entry: NamedClimbCatalogEntry }>
	>();

	/** The climbs the athlete named, in the form of the catalog. */
	async function athleteEntries(): Promise<Result<NamedClimbCatalogEntry[]>> {
		let rows: AthleteNamedClimb[];
		try {
			rows = await athleteClimbs.list();
		} catch (error) {
			return err(`Cannot read your named climbs: ${String(error)}`);
		}
		const seen = new Set<string>();
		const entries = rows.map((row) => {
			seen.add(row.id);
			const cached = built.get(row.id);
			if (
				cached &&
				cached.from.name === row.name &&
				cached.from.namedAt === row.namedAt &&
				cached.from.sourceClimbId === row.sourceClimbId
			)
				return cached.entry;
			const entry = athleteCatalogEntry(row);
			built.set(row.id, { from: row, entry });
			return entry;
		});
		for (const id of [...built.keys()]) if (!seen.has(id)) built.delete(id);
		return ok(entries);
	}

	return {
		/** The catalog climbs near a track, plus all climbs the athlete named. */
		async forTrack(box) {
			const [shipped, own] = await Promise.all([catalog.forTrack(box), athleteEntries()]);
			if (!shipped.ok) return shipped;
			if (!own.ok) return own;
			// All of them: they are few, and the matcher's own prefilter widens boxes by its radius.
			return ok([...shipped.value, ...own.value]);
		},
		/** The whole catalog, plus the climbs the athlete named. */
		async list() {
			const [shipped, own] = await Promise.all([catalog.list(), athleteEntries()]);
			if (!shipped.ok) return shipped;
			if (!own.ok) return own;
			return ok([...shipped.value, ...own.value]);
		},
		/**
		 * The shipped catalog's own status: the athlete's names are local, not part of the
		 * catalog a release ships, so they are not counted in it.
		 */
		describe() {
			return catalog.describe();
		}
	};
}
