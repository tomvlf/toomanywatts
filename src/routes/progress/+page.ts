// SPDX-License-Identifier: Apache-2.0
import { redirect } from '@sveltejs/kit';
import { resolve } from '$app/paths';

/** Fitness, fatigue and form moved to Athlete; old links and bookmarks land there. */
export function load() {
	redirect(308, resolve('/athlete'));
}
