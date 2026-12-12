// SPDX-License-Identifier: Apache-2.0
import type { RouteRepository } from '../../domain/ports';

/** List the locally stored routes for the route library page. */
export const ListRoutes = (routes: RouteRepository) => () => routes.list();

/** Look up one stored route; a missing ID stays undefined instead of a fake path. */
export const GetRoute = (routes: RouteRepository) => (id: string) => routes.get(id);
