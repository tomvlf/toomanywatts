// SPDX-License-Identifier: Apache-2.0
/*
 * Leaflet inserts string content with innerHTML. Building map content as DOM nodes keeps
 * climb names text, never markup.
 */

/** Tooltip content that shows any climb name literally. */
export function tooltipText(text: string, doc: Document = document): HTMLSpanElement {
	const label = doc.createElement('span');
	label.textContent = text;
	return label;
}
