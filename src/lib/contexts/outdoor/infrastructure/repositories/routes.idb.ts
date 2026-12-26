// SPDX-License-Identifier: Apache-2.0
/**
 * @file Stores planned routes.
 */

import { err, ok } from '$lib/shared-kernel/types';
import type { RecordStorePort } from '../../../persistence/domain/ports';
import type { Route, StoredRoute } from '../../domain/model';
import type { RouteRepository } from '../../domain/ports';
import { encodeRoute, upgradeRouteRow } from '../acl/polyline';

/** Routes read in one go, so the screen can be drawn in between. */
const PAGE = 2;

/**
 * Route storage over the shared IndexedDB store, polyline-encoded with segment gaps kept.
 * Reads upgrade legacy path rows; corrupt encoded rows read as absent, never as fake paths.
 */
export function routeRepository(store: RecordStorePort<StoredRoute>): RouteRepository {
	return {
		/** All stored routes, read a few at a time: decoding a long one takes a while on a phone. */
		async list() {
			const routes: Route[] = [];
			let after: string | null = null;
			for (;;) {
				const rows: StoredRoute[] = await store.listAfter(after, PAGE);
				for (const row of rows) {
					const route = upgradeRouteRow(row);
					if (route.ok) routes.push(route.value);
				}
				if (rows.length < PAGE) return routes;
				after = rows.at(-1)!.id;
			}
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
		},
		/** Forgets a route. */
		async remove(id) {
			try {
				await store.remove(id);
				return ok(undefined);
			} catch (error) {
				return err(`Cannot remove route: ${String(error)}`);
			}
		}
	};
}
