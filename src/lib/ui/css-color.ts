// SPDX-License-Identifier: Apache-2.0
/**
 * @file Looks up the app's colours for drawings, which cannot use the stylesheet by themselves.
 */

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

/** A CSS color as red, green and blue, 0 to 255, for code that writes pixels itself. */
export function cssChannels(color: string): readonly [number, number, number] {
	const probe = document.createElement('canvas').getContext('2d');
	if (!probe) return [0, 0, 0];
	// Canvas normalises any opaque CSS color to a six-digit hex.
	probe.fillStyle = color;
	const hex = String(probe.fillStyle);
	/** One of the three colour parts, 0 to 255. */
	const channel = (at: number) => Number.parseInt(hex.slice(at, at + 2), 16) || 0;
	return [channel(1), channel(3), channel(5)];
}
