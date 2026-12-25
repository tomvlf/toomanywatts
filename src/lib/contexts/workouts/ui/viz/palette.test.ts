// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import { segmentFill, zoneName } from './palette';

it('colors a step by its zone, and one without a zone neutral', () => {
	expect(segmentFill({ zone: 2 })).toBe('var(--color-zone-2)');
	expect(segmentFill({ zone: null })).toBe('var(--color-zone-none)');
});

it('names known zones and returns null without one', () => {
	expect(zoneName(4)).toBe('Z4 threshold');
	expect(zoneName(null)).toBeNull();
});
