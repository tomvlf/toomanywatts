// @vitest-environment jsdom
// SPDX-License-Identifier: Apache-2.0
import { afterEach, describe, expect, it, vi } from 'vitest';
import { applyColorScheme, onDeviceSchemeChange } from './color-scheme-dom';

/** A controllable prefers-color-scheme media query. */
function fakeDevice(dark: boolean) {
	const listeners = new Set<() => void>();
	const query = {
		get matches() {
			return dark;
		},
		addEventListener: (_: string, listener: () => void) => listeners.add(listener),
		removeEventListener: (_: string, listener: () => void) => listeners.delete(listener)
	};
	vi.stubGlobal('matchMedia', () => query);
	return {
		listeners,
		switchTo(next: boolean) {
			dark = next;
			listeners.forEach((listener) => listener());
		}
	};
}

afterEach(() => {
	vi.unstubAllGlobals();
	document.documentElement.removeAttribute('data-color-scheme');
	document.documentElement.removeAttribute('style');
	document.head.innerHTML = '';
});

describe('applyColorScheme', () => {
	it('resolves system from the device and marks the root', () => {
		fakeDevice(true);
		expect(applyColorScheme('system')).toBe('slate');
		expect(document.documentElement.dataset.colorScheme).toBe('slate');
		fakeDevice(false);
		expect(applyColorScheme('system')).toBe('sage');
	});

	it('keeps a fixed scheme and tints the browser toolbar to the navigation color', () => {
		fakeDevice(true);
		document.head.innerHTML = '<meta name="theme-color" content="old">';
		document.documentElement.style.setProperty('--color-sidebar', '#123456');
		expect(applyColorScheme('paper')).toBe('paper');
		expect(document.querySelector('meta')!.getAttribute('content')).toBe('#123456');
	});
});

describe('onDeviceSchemeChange', () => {
	it('reports device switches until unsubscribed', () => {
		const device = fakeDevice(false);
		const callback = vi.fn();
		const stop = onDeviceSchemeChange(callback);
		device.switchTo(true);
		expect(callback).toHaveBeenCalledTimes(1);
		stop();
		device.switchTo(false);
		expect(callback).toHaveBeenCalledTimes(1);
	});
});
