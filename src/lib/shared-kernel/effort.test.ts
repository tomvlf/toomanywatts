// SPDX-License-Identifier: Apache-2.0
import { afterEach, describe, expect, it } from 'vitest';
import { setLocale } from './locale';
import {
	EFFORT_KINDS,
	emphasisName,
	effortName,
	effortOf,
	EMPHASIS_NAMES,
	type Emphasis
} from './effort';

it('gives every kind of training at most one effort, and only a test has none', () => {
	const kinds = Object.keys(EMPHASIS_NAMES) as Emphasis[];
	expect(kinds.filter((kind) => effortOf(kind) === null)).toEqual(['test']);
	expect(Object.values(EFFORT_KINDS).flat()).toHaveLength(kinds.length - 1);
});

it('calls sweet spot hard, as the coach plans it', () => {
	expect(effortOf('sweetspot')).toBe('hard');
	expect(effortOf('tempo')).toBe('medium');
});

describe('effort and emphasis names in other locales', () => {
	afterEach(() => setLocale('en'));

	it('speaks French and Dutch, and keeps English after switching back', () => {
		setLocale('fr');
		expect(effortName('easy')).toBe('Facile');
		expect(effortName('all-out')).toBe('À fond');
		expect(emphasisName('threshold')).toBe('Seuil');
		expect(emphasisName('sweetspot')).toBe('Sweet spot');
		setLocale('nl');
		expect(effortName('hard')).toBe('Zwaar');
		expect(emphasisName('recovery')).toBe('Herstel');
		expect(emphasisName('test')).toBe('Conditietest');
		setLocale('en');
		expect(effortName('easy')).toBe('Easy');
		expect(emphasisName('threshold')).toBe('Threshold');
	});
});
