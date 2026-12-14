// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import {
	COLOR_SCHEME_CHOICES,
	DEFAULT_COLOR_SCHEME,
	isColorSchemeChoice,
	isDarkScheme,
	resolveColorScheme
} from './color-scheme';

describe('color scheme', () => {
	it('accepts only the closed list of choices', () => {
		expect(COLOR_SCHEME_CHOICES.every(isColorSchemeChoice)).toBe(true);
		for (const value of ['', 'Slate', 'dark', null, undefined, 3, 'url(x)'])
			expect(isColorSchemeChoice(value)).toBe(false);
	});

	it('follows the device by default: sage when light, slate when dark', () => {
		expect(DEFAULT_COLOR_SCHEME).toBe('system');
		expect(resolveColorScheme('system', false)).toBe('sage');
		expect(resolveColorScheme('system', true)).toBe('slate');
	});

	it('keeps a fixed choice whatever the device prefers', () => {
		expect(resolveColorScheme('paper', true)).toBe('paper');
		expect(resolveColorScheme('volt', false)).toBe('volt');
	});

	it('knows which palettes are dark', () => {
		expect(['brand', 'sage', 'paper'].map((s) => isDarkScheme(s as never))).toEqual([
			false,
			false,
			false
		]);
		expect(isDarkScheme('slate')).toBe(true);
		expect(isDarkScheme('plum')).toBe(true);
	});
});
