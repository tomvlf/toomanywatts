// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import { wellnessFrom } from './wellness';

it('starts 60 days back, then reads at least the last week again', () => {
	expect(wellnessFrom('2026-12-19', null)).toBe('2026-10-21');
	// A watch may send a night days later, after a newer one came in.
	expect(wellnessFrom('2026-12-19', '2026-12-19')).toBe('2026-12-13');
	expect(wellnessFrom('2026-12-19', '2026-12-15')).toBe('2026-12-13');
	expect(wellnessFrom('2026-12-19', '2026-12-01')).toBe('2026-12-01');
	expect(wellnessFrom('2026-12-19', '2026-01-01')).toBe('2026-10-21');
	expect(wellnessFrom('2026-12-19', '2027-01-01')).toBe('2026-12-13');
});
