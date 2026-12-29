// SPDX-License-Identifier: Apache-2.0
/**
 * @file Keeps fractional-pixel rounding from creating a scrollbar when content actually fits.
 */

/**
 * Mark whether an element needs its CSS overflow fallback. `scrollHeight` can round up while
 * `clientHeight` rounds down, reporting one pixel of scroll when the fractional content fits exactly.
 * One pixel is therefore tolerated; larger overflow keeps the scrollport. Without ResizeObserver the
 * stylesheet's `auto` fallback remains in force rather than risking clipped content.
 */
export function overflowWhenNeeded(element: HTMLElement): { destroy: () => void } {
	if (typeof ResizeObserver === 'undefined') return { destroy: () => {} };
	/** Measure the browser's integer scroll range, tolerating only its opposite rounding directions. */
	const measure = () => {
		element.dataset.overflow = element.scrollHeight - element.clientHeight > 1 ? 'auto' : 'clip';
	};
	measure();
	const observer = new ResizeObserver(measure);
	observer.observe(element);
	for (const child of element.children) observer.observe(child);
	/** Follow added days and changed words as well as element and direct-child resizes. */
	const mutations =
		typeof MutationObserver === 'undefined'
			? undefined
			: new MutationObserver(() => {
					for (const child of element.children) observer.observe(child);
					measure();
				});
	mutations?.observe(element, { childList: true, subtree: true, characterData: true });
	return {
		destroy: () => {
			observer.disconnect();
			mutations?.disconnect();
		}
	};
}
