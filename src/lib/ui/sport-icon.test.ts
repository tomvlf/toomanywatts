// SPDX-License-Identifier: Apache-2.0

import { describe, expect, it } from 'vitest';
import { sportIconPath } from './sport-icon';

describe('sportIconPath', () => {
	it('draws swimming and rowing and keeps an unknown sport on the fallback pulse', () => {
		expect(sportIconPath('swim')).toContain('M2 15');
		expect(sportIconPath('swim')).not.toBe(sportIconPath('ride'));
		expect(sportIconPath('row')).not.toBe(sportIconPath('swim'));
		expect(sportIconPath('row')).not.toBe(sportIconPath('unknown'));
		expect(sportIconPath('curling')).toBe(sportIconPath('unknown'));
	});

	it('keeps the existing kind refinements', () => {
		expect(sportIconPath('ride', 'mtb')).not.toBe(sportIconPath('ride'));
		expect(sportIconPath('run', 'trail')).not.toBe(sportIconPath('run'));
		expect(sportIconPath('swim', 'pool')).toBe(sportIconPath('swim', 'open-water'));
	});
});
