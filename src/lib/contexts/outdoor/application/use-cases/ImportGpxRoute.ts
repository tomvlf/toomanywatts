// SPDX-License-Identifier: Apache-2.0
/**
 * @file Saves a route from a file.
 */

import { err, ok, type Result } from '$lib/shared-kernel/types';
import { defaultSport, getSport, sportId, type SportId } from '$lib/shared-kernel/sports';
import type { GpxImport, RouteImporter, RouteRepository } from '../../domain/ports';
import type { Route } from '../../domain/model';
import '../../domain/events';

/** Import options: the athlete's own sport and name choices win over the file's metadata. */
export type ImportOptions = {
	/** The unique name the route gets. */
	id: string;
	/** The GPX text or Strava archive bytes, already read by the calling page. */
	source: GpxImport;
	/** Defaults to the file's own type and finally to ride, like every legacy record. */
	sport?: SportId;
	/** Overrides the file's name; null keeps the imported name or the honest unnamed state. */
	name?: string | null;
};

/**
 * Import one GPX route and store it with its segment gaps preserved. Corrupt files,
 * ambiguous archives and unknown sports are honest errors; nothing is stored then.
 */
export const ImportGpxRoute =
	(deps: {
		/** Reads the file. */
		importer: RouteImporter;
		/** Stores the route. */
		routes: RouteRepository;
		/** Announces that a route was added. */
		bus: import('$lib/shared-kernel/events').EventBus;
	}) =>
	async (input: ImportOptions): Promise<Result<Route>> => {
		const parsed = await deps.importer.import(input.source);
		if (!parsed.ok) return parsed;
		const sport = getSport(sportId(input.sport ?? parsed.value.sport ?? defaultSport));
		if (!sport.ok) return sport;
		if (!parsed.value.segments.length) return err('The imported route has no points.');
		const route: Route = {
			id: input.id,
			name: input.name !== undefined ? input.name : parsed.value.name,
			sport: sport.value.id,
			segments: parsed.value.segments
		};
		const saved = await deps.routes.save(route);
		if (!saved.ok) return saved;
		deps.bus.emit('RouteImported', { id: route.id });
		return ok(route);
	};
