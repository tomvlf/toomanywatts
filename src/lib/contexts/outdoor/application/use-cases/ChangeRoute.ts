// SPDX-License-Identifier: Apache-2.0
/**
 * @file Gives a stored route another name, or removes it from this device.
 */

import { attempt, err, type ID, type Result } from '$lib/shared-kernel/types';
import type { RouteRepository } from '../../domain/ports';

/** Give a stored route another name. An empty name is refused: the list would show a blank row. */
export const RenameRoute =
	(routes: RouteRepository) =>
	async (id: ID, name: string): Promise<Result<void>> => {
		const wanted = name.trim();
		if (!wanted) return err('Give the route a name.');
		return attempt('Cannot rename the route', async () => {
			const route = await routes.get(id);
			if (!route) return err('This route is no longer stored.');
			return routes.save({ ...route, name: wanted });
		});
	};

/**
 * Remove a route. Rides already saved on it stay: they hold their own measurements and only remember
 * which route they followed. Removing one that is already gone is no error.
 */
export const RemoveRoute =
	(routes: RouteRepository) =>
	(id: ID): Promise<Result<void>> =>
		routes.remove(id);
