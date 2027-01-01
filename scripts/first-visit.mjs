// SPDX-License-Identifier: Apache-2.0
/**
 * Whether this is a first visit to the app's own address, which starts at the welcome page. It
 * says so once: whoever has anything of the app on this device goes straight in. Storage that
 * refuses counts as known, so the two pages never send a visitor back and forth. The Android app
 * never goes there: it cannot show the page, and its visitors already have the app.
 *
 * finalize.mjs writes this function into the app's bootstrap, so it uses nothing from outside.
 *
 * @param {string} root the path of the app's own address, `/` unless TMW_BASE is set
 */
export function isFirstVisit(root) {
	try {
		const known =
			Object.keys(localStorage).some((key) => key.startsWith('tmw')) ||
			!!navigator.serviceWorker?.controller ||
			!!(/** @type {any} */ (globalThis).Capacitor?.isNativePlatform?.()) ||
			matchMedia('(display-mode: standalone)').matches;
		localStorage.setItem('tmw.welcome', 'seen');
		return !known && location.pathname === root;
	} catch {
		return false;
	}
}
