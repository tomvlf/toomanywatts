// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import { memoryColorSchemeStore } from '../../domain/memory';
import { colorSchemeFor, readColorScheme } from './color-scheme';

describe('readColorScheme', () => {
	it('defaults to following the device when nothing was chosen', () => {
		expect(readColorScheme(memoryColorSchemeStore())()).toEqual({
			ok: true,
			value: { choice: 'system' }
		});
	});

	it('returns the saved choice', () => {
		expect(readColorScheme(memoryColorSchemeStore('plum'))()).toEqual({
			ok: true,
			value: { choice: 'plum' }
		});
	});

	it('reports a storage failure instead of guessing', () => {
		expect(readColorScheme(memoryColorSchemeStore(null, 'blocked'))()).toEqual({
			ok: false,
			error: 'blocked'
		});
	});
});

describe('colorSchemeFor', () => {
	it('resolves system and says whether the palette is dark', () => {
		expect(colorSchemeFor('system', true)).toEqual({ scheme: 'slate', dark: true });
		expect(colorSchemeFor('system', false)).toEqual({ scheme: 'sage', dark: false });
		expect(colorSchemeFor('paper', true)).toEqual({ scheme: 'paper', dark: false });
	});
});
