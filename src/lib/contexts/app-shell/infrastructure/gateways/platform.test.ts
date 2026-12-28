// SPDX-License-Identifier: Apache-2.0
import { afterEach, describe, expect, it, vi } from 'vitest';
import { currentPlatform, isNative } from './platform';

afterEach(() => vi.unstubAllGlobals());

describe('currentPlatform', () => {
	it('is web when the native global is absent', () => {
		expect(currentPlatform(() => undefined)).toBe('web');
	});

	it('is web when the global has no platform check', () => {
		expect(currentPlatform(() => ({}))).toBe('web');
	});

	it('is android when the native shell reports itself', () => {
		expect(currentPlatform(() => ({ isNativePlatform: () => true }))).toBe('android');
	});

	it('is web when the native shell reports the web platform', () => {
		expect(currentPlatform(() => ({ isNativePlatform: () => false }))).toBe('web');
	});

	it('reads the injected global by default: web in a plain browser', () => {
		expect(currentPlatform()).toBe('web');
	});

	it('reads the injected global by default: android when the shell provides it', () => {
		vi.stubGlobal('Capacitor', { isNativePlatform: () => true });
		expect(currentPlatform()).toBe('android');
		expect(isNative()).toBe(true);
	});
});

describe('isNative', () => {
	it('is false for an injected web platform', () => {
		expect(isNative(() => ({ isNativePlatform: () => false }))).toBe(false);
		expect(isNative(() => undefined)).toBe(false);
	});
});
