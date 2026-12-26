// SPDX-License-Identifier: Apache-2.0
import { localDay } from '$lib/contexts/analysis/application/queries/activity-calendar';

/**
 * Read a page again when it returns to view on another day: an installed app stays open
 * overnight. Plans and fitness count UTC days and the rest local ones, so either change counts.
 */
export function onNewDay(read: () => void): () => void {
	/** Today's date, both local and in world time, because the coach may use either. */
	const days = () => `${localDay(Date.now())} ${new Date().toISOString().slice(0, 10)}`;
	let seen = days();
	/** Called when the app comes back into view; reads again only when the day has changed. */
	const onVisible = () => {
		if (document.hidden || days() === seen) return;
		seen = days();
		read();
	};
	document.addEventListener('visibilitychange', onVisible);
	return () => document.removeEventListener('visibilitychange', onVisible);
}
