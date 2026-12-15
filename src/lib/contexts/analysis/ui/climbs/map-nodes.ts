// SPDX-License-Identifier: Apache-2.0
/*
 * Leaflet inserts string content with innerHTML. Building map content as DOM nodes keeps
 * climb names text, never markup, and sets colours through the CSSOM, which the production
 * CSP allows where an inline style attribute is dropped.
 */

/** The coloured marker dot; decorative, since the marker's title names the climb. */
export function markerDot(color: string, doc: Document = document): HTMLSpanElement {
	const dot = doc.createElement('span');
	dot.setAttribute('aria-hidden', 'true');
	dot.style.background = color;
	return dot;
}

/** Tooltip content that shows any climb name literally. */
export function tooltipText(text: string, doc: Document = document): HTMLSpanElement {
	const label = doc.createElement('span');
	label.textContent = text;
	return label;
}
