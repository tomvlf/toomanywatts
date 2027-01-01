// SPDX-License-Identifier: Apache-2.0
/**
 * @file Makes a route out of a ride, to ride it again.
 */

import { attempt, err, ok, type Result } from '$lib/shared-kernel/types';
import type { EventBus } from '$lib/shared-kernel/events';
import { getSport, sportId } from '$lib/shared-kernel/sports';
import type { RouteRepository, TrackRepository } from '../../domain/ports';
import type { Route, RoutePoint } from '../../domain/model';
import '../../domain/events';

/** Planning input: the route's identity and the ridden track it reuses. */
export type PlanInput = {
	/** The unique name the route gets. */
	id: string;
	/** The saved track whose measured path becomes the planned route. */
	trackId: string;
	/** A planned route is named by the athlete; unnamed plans stay null, never fake. */
	name?: string | null;
};

/**
 * Plan a route from a recorded track: the measured path becomes an intended path,
 * keeping the segment gaps. An absent or empty track is an error, never an empty route.
 */
export const PlanRoute =
	(deps: { tracks: TrackRepository; routes: RouteRepository; bus: EventBus }) =>
	(input: PlanInput): Promise<Result<Route>> =>
		attempt('Cannot make a route', async () => {
			const track = await deps.tracks.get(input.trackId);
			if (!track) return err('Unknown track.');
			const sport = getSport(sportId(track.sport));
			if (!sport.ok) return sport;
			const segments = track.segments.map((segment) =>
				segment.points.map((point): RoutePoint => ({
					lat: point.lat,
					lng: point.lng,
					alt: point.elevation,
					time: 'at' in point ? point.at : null
				}))
			);
			if (!segments.some((segment) => segment.length))
				return err('The track has no points to plan from.');
			const route: Route = {
				id: input.id,
				name: input.name ?? null,
				sport: sport.value.id,
				segments
			};
			const saved = await deps.routes.save(route);
			if (!saved.ok) return saved;
			deps.bus.emit('RouteImported', { id: route.id });
			return ok(route);
		});
