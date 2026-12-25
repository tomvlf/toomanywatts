// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import { EFFORT_KINDS, effortOf, EMPHASIS_NAMES, type Emphasis } from './effort';

it('gives every kind of training at most one effort, and only a test has none', () => {
	const kinds = Object.keys(EMPHASIS_NAMES) as Emphasis[];
	expect(kinds.filter((kind) => effortOf(kind) === null)).toEqual(['test']);
	expect(Object.values(EFFORT_KINDS).flat()).toHaveLength(kinds.length - 1);
});

it('calls sweet spot hard, as the coach plans it', () => {
	expect(effortOf('sweetspot')).toBe('hard');
	expect(effortOf('tempo')).toBe('medium');
});
