// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import {
	DEFAULT_AI_MODEL,
	keyHint,
	MISTRAL_API,
	MISTRAL_ORIGIN,
	parseAiKey
} from './model';

it('names one origin and derives the API base from it', () => {
	expect(MISTRAL_ORIGIN).toBe('https://api.mistral.ai');
	expect(MISTRAL_API).toBe('https://api.mistral.ai/v1');
	expect(DEFAULT_AI_MODEL.length).toBeGreaterThan(0);
});

it('accepts a plausible key and trims surrounding whitespace', () => {
	const parsed = parseAiKey('  abcDEF123456  ');
	expect(parsed).toEqual({ ok: true, value: 'abcDEF123456' });
});

it('refuses empty, overlong and non-printable keys before any request', () => {
	expect(parseAiKey('').ok).toBe(false);
	expect(parseAiKey('   ').ok).toBe(false);
	expect(parseAiKey('x'.repeat(201)).ok).toBe(false);
	expect(parseAiKey('ab\ncd').ok).toBe(false);
	expect(parseAiKey('ab cd').ok).toBe(false);
});

it('hints only the last four characters', () => {
	expect(keyHint('abcdefghij')).toBe('ghij');
});
