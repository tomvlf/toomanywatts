// SPDX-License-Identifier: Apache-2.0
/**
 * @file Stores planned routes.
 */

import { err, ok } from '$lib/shared-kernel/types';
import type { RecordStorePort } from '../../../persistence/domain/ports';
import type { Route, StoredRoute } from '../../domain/model';
import type { RouteRepository } from '../../domain/ports';
import { encodeRoute, upgradeRouteRow } from '../acl/polyline';

/**
 * Route storage over the shared IndexedDB store, polyline-encoded with segment gaps kept.
 * Reads upgrade legacy path rows; corrupt encoded rows read as absent, never as fake paths.
 */
export function routeRepository(store: RecordStorePort<StoredRoute>): RouteRepository {
	return {
		/** All stored routes. */
		async list() {
			const rows = await store.list();
			const routes: Route[] = [];
			for (const row of rows) {
				const route = upgradeRouteRow(row);
				if (route.ok) routes.push(route.value);
			}
			return routes;
		},
		/** One route. */
		async get(id) {
			const row = await store.get(id);
			if (!row) return undefined;
			const route = upgradeRouteRow(row);
			return route.ok ? route.value : undefined;
		},
		/** Stores a route. */
		async save(route) {
			try {
				await store.putAll([encodeRoute(route)]);
				return ok(undefined);
			} catch (error) {
				return err(`Cannot save route: ${String(error)}`);
			}
		}
	};
}
