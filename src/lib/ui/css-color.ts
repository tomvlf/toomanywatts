// SPDX-License-Identifier: Apache-2.0

/**
 * Resolve color tokens for Canvas 2D and Leaflet, which cannot read CSS custom properties.
 * Call once per redraw, never per sample. A token that is not defined falls back to the
 * system text color, so a missing token draws visibly instead of silently disappearing.
 */
export function cssColors<K extends string>(
	element: Element,
	tokens: Readonly<Record<K, `--${string}`>>
): Record<K, string> {
	const style = getComputedStyle(element);
	const entries = Object.entries(tokens) as [K, string][];
	return Object.fromEntries(
		entries.map(([key, name]) => [key, style.getPropertyValue(name).trim() || 'CanvasText'])
	) as Record<K, string>;
}

/** Call back after the color scheme on the root element changes. Returns the unsubscribe. */
export function onColorSchemeChange(callback: () => void): () => void {
	const observer = new MutationObserver(() => callback());
	observer.observe(document.documentElement, {
		attributes: true,
		attributeFilter: ['data-color-scheme']
	});
	return () => observer.disconnect();
}
