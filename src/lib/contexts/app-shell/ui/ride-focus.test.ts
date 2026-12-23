// @vitest-environment jsdom
// SPDX-License-Identifier: Apache-2.0
import { afterEach, describe, expect, it, vi } from 'vitest';
import { rideFocus, setRideFocus } from './ride-focus.svelte';

afterEach(() => {
	vi.unstubAllGlobals();
	setRideFocus(false);
});

describe('ride focus', () => {
	it('starts off with no marker on the document element', () => {
		expect(rideFocus.on).toBe(false);
		expect(document.documentElement.dataset.rideFocus).toBeUndefined();
	});

	it('marks the document element while a session runs', () => {
		setRideFocus(true);
		expect(rideFocus.on).toBe(true);
		expect(document.documentElement.dataset.rideFocus).toBe('');
	});

	it('clears the marker when the session ends', () => {
		setRideFocus(true);
		setRideFocus(false);
		expect(rideFocus.on).toBe(false);
		expect(document.documentElement.dataset.rideFocus).toBeUndefined();
	});

	it('still tracks the state when no document exists (server side)', () => {
		vi.stubGlobal('document', undefined);
		setRideFocus(true);
		expect(rideFocus.on).toBe(true);
		expect(() => setRideFocus(false)).not.toThrow();
		expect(rideFocus.on).toBe(false);
	});
});
