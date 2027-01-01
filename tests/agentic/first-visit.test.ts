// SPDX-License-Identifier: Apache-2.0
import { afterEach, expect, it, vi } from 'vitest';
import { isFirstVisit } from '../../scripts/first-visit.mjs';

afterEach(() => vi.unstubAllGlobals());

/** A device without anything of the app on it. */
function newDevice() {
	const rows: Record<string, string> = {};
	Object.defineProperty(rows, 'setItem', {
		value: (key: string, value: string) => void (rows[key] = value)
	});
	vi.stubGlobal('localStorage', rows);
	vi.stubGlobal('navigator', {});
	vi.stubGlobal('location', { pathname: '/' });
	vi.stubGlobal('matchMedia', () => ({ matches: false }));
}

it('starts a first visit at the welcome page once', () => {
	newDevice();
	expect(isFirstVisit('/')).toBe(true);
	expect(isFirstVisit('/')).toBe(false);
});

it('never sends the Android app there: it cannot show that page', () => {
	newDevice();
	vi.stubGlobal('Capacitor', { isNativePlatform: () => true });
	expect(isFirstVisit('/')).toBe(false);
});
