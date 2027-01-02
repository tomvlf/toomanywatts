// SPDX-License-Identifier: Apache-2.0
/**
 * @file Fetches a road to follow from the parts of the app that keep roads.
 */

import { formatDate } from '$lib/shared-kernel/format';
import { getLocale, type Locale } from '$lib/shared-kernel/locale';
import { ok, type ID, type Result } from '$lib/shared-kernel/types';
import type { RouteProfile } from '$lib/contexts/outdoor/application/dto';
import type { ActivityRideProfile } from '$lib/contexts/analysis/application/queries/activity-ride-profile';
import type { ClimbRideProfile } from '$lib/contexts/analysis/application/queries/climb-ride-profile';
import { coursePart, type CourseProfile } from '../../domain/course-ride';
import type { CourseProfiles } from '../../domain/ports';

/** The published queries riding reads courses through; their errors pass through unchanged. */
export type CourseQueries = Readonly<{
	/** Reads a planned route. */
	route(id: ID): Promise<Result<RouteProfile>>;
	/** Reads a climb the athlete rode. */
	climb(id: ID): Promise<Result<ClimbRideProfile>>;
	/** Reads a climb of the list of known climbs. */
	'catalog-climb'(id: ID): Promise<Result<ClimbRideProfile>>;
	/** Reads the road of a saved activity. */
	activity(id: ID): Promise<Result<ActivityRideProfile>>;
}>;

/** What a road without a name is called. */
const UNNAMED: Record<
	Locale,
	Readonly<{
		/** An activity whose day is unknown too. */
		ride: string;
		/** An activity, by its day. */
		ride_on: (date: string) => string;
		/** A planned route. */
		route: string;
	}>
> = {
	en: { ride: 'Unnamed ride', ride_on: (date) => `Ride, ${date}`, route: 'Unnamed route' },
	fr: {
		ride: 'Sortie sans nom',
		ride_on: (date) => `Sortie, ${date}`,
		route: 'Itinéraire sans nom'
	},
	nl: { ride: 'Naamloze rit', ride_on: (date) => `Rit, ${date}`, route: 'Naamloze route' }
};

/** Translate Outdoor's route profile and Analysis' climbs and activities into riding's course. */
export function courseProfiles(queries: CourseQueries): CourseProfiles {
	return {
		/** Reads the height profile of a course. */
		async load(source): Promise<Result<CourseProfile>> {
			const { kind, id } = source;
			const read = await queries[kind](id);
			if (!read.ok) return read;
			const { name, lengthM, points } = read.value;
			const words = UNNAMED[getLocale()];
			// An activity without a name is known by its day.
			const recordedAt = 'recordedAt' in read.value ? read.value.recordedAt : null;
			const day = recordedAt === null ? words.ride : words.ride_on(formatDate(recordedAt));
			const unnamed = kind === 'activity' ? day : words.route;
			const { part, ...road } = source;
			const whole = { source: road, name: name ?? unnamed, lengthM, points };
			return part ? coursePart(whole, part) : ok(whole);
		}
	};
}
