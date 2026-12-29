// SPDX-License-Identifier: Apache-2.0

/**
 * @file Keeps artwork geometry in step with fractional CSS pixel heights.
 */

/** Observe an element's height without the rounding of `clientHeight`. */
export function observeHeight(
	element: HTMLElement,
	update: (height: number) => void
): () => void {
	/** Read the current fractional height. */
	const measure = () => update(element.getBoundingClientRect().height);
	measure();
	if (typeof ResizeObserver === 'undefined') return () => {};
	const observer = new ResizeObserver(measure);
	observer.observe(element);
	return () => observer.disconnect();
}
