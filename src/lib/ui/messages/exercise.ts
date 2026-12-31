// SPDX-License-Identifier: Apache-2.0
/**
 * @file Exercises every message of a catalog in every locale: the locales carry the same
 * keys, every word is non-empty, and every message function renders a non-empty string with
 * sample arguments. Colocated catalog tests call this; it proves each locale renders and
 * keeps the translated data files covered by the unit run.
 */

import { expect } from 'vitest';

/** Sample argument vectors; a message renders when at least one vector fits its parameters. */
const VECTORS: readonly (readonly unknown[])[] = [
	[],
	['x'],
	[1],
	[0],
	[null],
	[true],
	[['a', 'b']],
	[new Date(0)],
	['x', 'y'],
	['x', 1],
	[1, 'x'],
	[1, 2],
	[0, 0],
	[null, null],
	['x', 'y', 'z'],
	['x', 1, true],
	[1, 2, 3],
	['2027-02-04', 1],
	[1, 2, 3, 4],
	['a', 'b', 'c', 'd'],
	[1, 2, 3, 4, 5]
];

/** One message function must render a non-empty string with at least one sample vector. */
function renders(fn: (...args: unknown[]) => unknown, label: string): void {
	for (const args of VECTORS) {
		try {
			const out = fn(...args);
			if (typeof out === 'string' && out.length > 0) return;
		} catch {
			// This vector does not fit the parameters; try the next.
		}
	}
	throw new Error(`${label} rendered no non-empty string with any sample arguments`);
}

/** Walks one catalog value: words must be non-empty, functions must render, groups recurse. */
function walk(value: unknown, label: string): void {
	if (typeof value === 'string') {
		expect(value.length, label).toBeGreaterThan(0);
		return;
	}
	if (typeof value === 'function') {
		renders(value as (...args: unknown[]) => unknown, label);
		return;
	}
	if (Array.isArray(value)) {
		value.forEach((item, index) => walk(item, `${label}[${index}]`));
		return;
	}
	if (value && typeof value === 'object') {
		for (const [key, item] of Object.entries(value)) walk(item, `${label}.${key}`);
		return;
	}
	throw new Error(`${label} is neither a word, a function nor a group`);
}

/**
 * Asserts every locale carries the same top-level keys and every message renders in every
 * locale. `catalogs` maps a locale name to its catalog object, nested groups included.
 */
export function exerciseCatalogs(catalogs: Record<string, Record<string, unknown>>): void {
	const entries = Object.entries(catalogs);
	expect(entries.length).toBeGreaterThanOrEqual(2);
	const [referenceLocale, reference] = entries[0];
	const referenceKeys = Object.keys(reference).sort();
	for (const [locale, catalog] of entries) {
		expect(Object.keys(catalog).sort(), `${locale} keys vs ${referenceLocale}`).toEqual(referenceKeys);
	}
	for (const [locale, catalog] of entries) {
		for (const [key, value] of Object.entries(catalog)) walk(value, `${locale}.${key}`);
	}
}
