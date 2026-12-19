// SPDX-License-Identifier: Apache-2.0
import { ok, type ID, type Result } from '$lib/shared-kernel/types';
import type { RouteProfile } from '$lib/contexts/outdoor/application/dto';
import type { ClimbRideProfile } from '$lib/contexts/analysis/application/queries/climb-ride-profile';
import type { CourseProfile } from '../../domain/course-ride';
import type { CourseProfiles } from '../../domain/ports';

/** The two published queries riding reads courses through; their errors pass through unchanged. */
export type CourseQueries = Readonly<{
	route(id: ID): Promise<Result<RouteProfile>>;
	climb(id: ID): Promise<Result<ClimbRideProfile>>;
}>;

/** Translate Outdoor's route profile and Analysis' climb profile into riding's course. */
export function courseProfiles(queries: CourseQueries): CourseProfiles {
	return {
		async load(source): Promise<Result<CourseProfile>> {
			if (source.kind === 'route') {
				const route = await queries.route(source.id);
				if (!route.ok) return route;
				return ok({
					source,
					name: route.value.name ?? 'Unnamed route',
					lengthM: route.value.lengthM,
					points: route.value.points
				});
			}
			const climb = await queries.climb(source.id);
			if (!climb.ok) return climb;
			return ok({
				source,
				name: climb.value.name,
				lengthM: climb.value.lengthM,
				points: climb.value.points
			});
		}
	};
}
