// SPDX-License-Identifier: Apache-2.0
/**
 * @file The outdoor context's words in English. This file is the contract: `Messages` is its
 * type, and fr.ts and nl.ts must match it exactly — the TypeScript compiler fails the build
 * when a key is missing, extra or has the wrong arguments. Read messages through `messages()`
 * in index.ts, never by importing this file directly.
 */

export const en = {
	/** The GPX import field (GpxRouteImport). */
	import_gpx_route: 'Import a GPX route',
	reading_route: 'Reading the route…',
	/** The stored route's name, in the words the athlete gave it; null when it has none. */
	saved_route: (name: string | null) => (name ? `Saved “${name}”` : 'Saved'),
	file_too_large: 'That file is larger than 256 MiB. Choose a smaller GPX file.',
	/** The codec's own words stay as they are; only the frame around them is translated. */
	import_failed: (error: string) =>
		`Could not import the route: ${error} Choose another GPX file.`,
	read_failed: (cause: string) => `Cannot read that file: ${cause}`,

	/** The Routes page and the route picker. */
	unnamed_route: 'Unnamed route',
	no_routes: 'No routes',
	read_routes_failed: (cause: string) => `Cannot read your routes: ${cause}`,
	save_failed: 'Cannot save this.',
	save_failed_cause: (cause: string) => `Cannot save this: ${cause}`,
	add_gpx: 'Add GPX',
	/** The picture of the route, for screen readers. */
	route_picture: 'Route',
	/** The unit word beside the metres climbed: "120 m up". */
	metres_up: 'm up',
	part_ride_whole: (range: string) => `Part from ${range}; ride the whole route`,
	more_for: (name: string) => `More for ${name}`,
	part_start: 'Start of the part',
	part_finish: 'Finish of the part',
	your_routes: 'Your routes',
	start: 'Start',
	make_goal: 'Make it my goal',
	no_heights: 'This file has no heights.',
	other_routes: 'Other routes',
	remove_route_confirm: (name: string) => `Remove ${name}?`,
	remove: 'Remove',
	keep: 'Keep',
	name_label: 'Name',
	save_name: 'Save name'
};

/** The shape every locale's catalog must have. */
export type Messages = typeof en;
