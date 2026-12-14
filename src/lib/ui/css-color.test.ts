// @vitest-environment jsdom
// SPDX-License-Identifier: Apache-2.0
import { afterEach, expect, it, vi } from 'vitest';
import { cssColors, onColorSchemeChange } from './css-color';

afterEach(() => {
	document.documentElement.removeAttribute('data-color-scheme');
	document.documentElement.removeAttribute('style');
});

it('reads defined tokens and falls back to the system text color for missing ones', () => {
	document.documentElement.style.setProperty('--color-text', ' #102952 ');
	expect(
		cssColors(document.documentElement, { ink: '--color-text', grid: '--color-none' })
	).toEqual({ ink: '#102952', grid: 'CanvasText' });
});

it('reports color scheme changes until unsubscribed', async () => {
	const callback = vi.fn();
	const stop = onColorSchemeChange(callback);
	document.documentElement.dataset.colorScheme = 'slate';
	await Promise.resolve();
	expect(callback).toHaveBeenCalledTimes(1);
	stop();
	document.documentElement.dataset.colorScheme = 'sage';
	await Promise.resolve();
	expect(callback).toHaveBeenCalledTimes(1);
});
