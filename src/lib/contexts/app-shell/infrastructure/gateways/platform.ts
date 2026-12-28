// SPDX-License-Identifier: Apache-2.0
/**
 * @file Tells the web from a native shell. A native shell injects a Capacitor global into
 * the WebView; a plain browser does not. Detection reads that global instead of importing
 * the native runtime, so the web bundle never carries it and the licenses build stays
 * unchanged until a native plugin is actually used.
 */

/** The platforms the app can run on. */
export type AppPlatform = 'web' | 'android';

/** The part of the injected Capacitor global this module reads. */
type CapacitorGlobal = { isNativePlatform?: () => boolean };

/**
 * The platform the app runs on. Injected for tests; the default reads the global the
 * native shell provides, and a missing or partial global means a plain browser.
 */
export function currentPlatform(
	capacitor: () => CapacitorGlobal | undefined = () =>
		(globalThis as { Capacitor?: CapacitorGlobal }).Capacitor
): AppPlatform {
	return capacitor()?.isNativePlatform?.() ? 'android' : 'web';
}

/** True on a native shell (the Android app), false in a plain browser. */
export function isNative(capacitor?: () => CapacitorGlobal | undefined): boolean {
	return currentPlatform(capacitor) === 'android';
}
