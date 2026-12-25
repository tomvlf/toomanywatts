// SPDX-License-Identifier: Apache-2.0
import { redirect } from '@sveltejs/kit';
import { resolve } from '$app/paths';

/** The list of named climbs is part of the climbs page; old links and bookmarks land there. */
export function load() {
	redirect(308, resolve('/climbs'));
}
