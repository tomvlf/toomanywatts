// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import { wellnessFrom } from './wellness';

it('starts 60 days back, then at the newest stored day, never after today', () => {
	expect(wellnessFrom('2026-12-19', null)).toBe('2026-10-21');
	expect(wellnessFrom('2026-12-19', '2026-12-15')).toBe('2026-12-15');
	expect(wellnessFrom('2026-12-19', '2026-01-01')).toBe('2026-10-21');
	expect(wellnessFrom('2026-12-19', '2027-01-01')).toBe('2026-12-19');
});
