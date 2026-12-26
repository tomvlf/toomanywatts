// SPDX-License-Identifier: Apache-2.0
/**
 * @file Brings the reader back to where they were in a list that takes a moment to load.
 */

/** How long a page may take to grow back to its old height. */
const PATIENCE_MS = 5000;
/** What a reader does to scroll; from then on the page is theirs. */
const HANDS = ['wheel', 'touchstart', 'pointerdown', 'keydown'] as const;

/**
 * Finish the scroll that Back asks for on a page that reads its data after it opens. The router
 * scrolls once, while the list is still empty and the page short. This waits until the page is
 * high enough and then goes to `top`. It gives up when the reader scrolls, or after five seconds.
 * Returns the way to stop earlier.
 */
export function scrollWhenHighEnough(top: number, page: Element): () => void {
	const observer = new ResizeObserver(reach);
	const timer = setTimeout(stop, PATIENCE_MS);
	/** Stops waiting, for example because the athlete scrolls. */
	function stop() {
		clearTimeout(timer);
		observer.disconnect();
		for (const hand of HANDS) removeEventListener(hand, stop);
	}
	/** Goes to the old place once the page is long enough. */
	function reach() {
		if (document.documentElement.scrollHeight - innerHeight < top) return;
		stop();
		scrollTo({ top, behavior: 'instant' });
	}
	for (const hand of HANDS) addEventListener(hand, stop, { passive: true });
	observer.observe(page);
	return stop;
}
