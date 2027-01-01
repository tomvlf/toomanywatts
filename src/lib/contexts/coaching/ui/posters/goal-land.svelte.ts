// SPDX-License-Identifier: Apache-2.0
/**
 * @file Follows the goal of a picture and has its land ready; a goal on the water loads its land first.
 */
import type { GoalLook } from '$lib/ui/art/goals.js';
import { landOf, loadLand } from './land';
import type { PosterId } from './poster';

/**
 * The land of the goal that `art` names. It is null while a water drawing is on its way, so a swimmer
 * never sees the mountains of another goal first. Call it while a component is being made.
 */
export function goalLand(art: () => PosterId): { readonly look: GoalLook | null } {
	let look = $state.raw<GoalLook | null>(landOf(art()));
	$effect(() => {
		const wanted = art();
		look = landOf(wanted);
		if (look) return;
		let active = true;
		void loadLand(wanted).then((value) => {
			if (active) look = value;
		});
		return () => {
			active = false;
		};
	});
	return {
		get look() {
			return look;
		}
	};
}
