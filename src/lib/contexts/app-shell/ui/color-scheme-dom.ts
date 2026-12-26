// SPDX-License-Identifier: Apache-2.0
/**
 * @file Changes the colours on the page itself.
 */

import type { ColorScheme, ColorSchemeChoice } from '../application/dto';
import { colorSchemeFor } from '../application/queries/color-scheme';

/** The browser's answer to "does this device prefer dark?". */
const DARK_QUERY = '(prefers-color-scheme: dark)';

/**
 * Draw the whole app with a scheme: set data-color-scheme on the root (schemes.css does the
 * rest) and tint the browser toolbar to match the navigation. Canvas charts redraw through
 * onColorSchemeChange. Returns the palette actually applied.
 */
export function applyColorScheme(
	choice: ColorSchemeChoice,
	root: HTMLElement = document.documentElement
): ColorScheme {
	const prefersDark = globalThis.matchMedia?.(DARK_QUERY).matches ?? false;
	const { scheme } = colorSchemeFor(choice, prefersDark);
	root.dataset.colorScheme = scheme;
	const toolbar = getComputedStyle(root).getPropertyValue('--color-sidebar').trim();
	if (toolbar) document.querySelector('meta[name="theme-color"]')?.setAttribute('content', toolbar);
	return scheme;
}

/** Call back when the device switches between light and dark. Returns the unsubscribe. */
export function onDeviceSchemeChange(callback: () => void): () => void {
	const query = globalThis.matchMedia?.(DARK_QUERY);
	if (!query) return () => {};
	query.addEventListener('change', callback);
	return () => query.removeEventListener('change', callback);
}
