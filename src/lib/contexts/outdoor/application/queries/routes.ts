// SPDX-License-Identifier: Apache-2.0
/**
 * @file Answers questions about planned routes.
 */

import { attempt, err, ok, type ID, type Result } from '$lib/shared-kernel/types';
import type { RouteRepository } from '../../domain/ports';
import { routeProfile, type RouteProfile } from '../../domain/services/route-profile';
import { summarizeRoute, type RouteSummary } from '../../domain/services/route-shape';

/** List the locally stored routes for the route library page. */
export const ListRoutes = (routes: RouteRepository) => () => routes.list();

/**
 * Every stored route with its length and hills, by name; the ones without a name come last. The app can
 * draw the screen between two routes, because working out a long one takes a while on a phone.
 */
export const ListRouteSummaries =
	(routes: RouteRepository) => async (): Promise<Result<RouteSummary[]>> => {
		try {
			const summaries: RouteSummary[] = [];
			for (const route of await routes.list()) {
				summaries.push(summarizeRoute(route));
				await new Promise((resolve) => setTimeout(resolve));
			}
			return ok(
				summaries.sort((a, b) =>
					a.name === null || b.name === null
						? Number(a.name === null) - Number(b.name === null)
						: a.name.localeCompare(b.name)
				)
			);
		} catch (error) {
			return err(`Cannot read your routes: ${String(error)}`);
		}
	};

/** Look up one stored route; a missing ID stays undefined instead of a fake path. */
export const GetRoute = (routes: RouteRepository) => (id: string) => routes.get(id);

/** The distance-indexed elevation profile an indoor ride follows; refused without measured altitude. */
export const GetRouteProfile =
	(routes: RouteRepository) =>
	(id: ID): Promise<Result<RouteProfile>> =>
		attempt('Cannot read the route', async () => {
			const route = await routes.get(id);
			return route ? routeProfile(route) : err('This route is no longer stored.');
		});
