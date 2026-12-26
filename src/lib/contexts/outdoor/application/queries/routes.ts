// SPDX-License-Identifier: Apache-2.0
/**
 * @file Answers questions about planned routes.
 */

import { err, type ID, type Result } from '$lib/shared-kernel/types';
import type { RouteRepository } from '../../domain/ports';
import { routeProfile, type RouteProfile } from '../../domain/services/route-profile';

/** List the locally stored routes for the route library page. */
export const ListRoutes = (routes: RouteRepository) => () => routes.list();

/** Look up one stored route; a missing ID stays undefined instead of a fake path. */
export const GetRoute = (routes: RouteRepository) => (id: string) => routes.get(id);

/** The distance-indexed elevation profile an indoor ride follows; refused without measured altitude. */
export const GetRouteProfile =
	(routes: RouteRepository) =>
	async (id: ID): Promise<Result<RouteProfile>> => {
		const route = await routes.get(id);
		return route ? routeProfile(route) : err('This route is no longer stored.');
	};
