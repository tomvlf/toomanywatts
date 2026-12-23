// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import {
	segmentFill,
	unprescribedFill,
	unzonedFill,
	zoneColor,
	zoneFill,
	zoneName
} from './palette';

describe('segmentFill', () => {
	it('colours zoned steps by zone', () => {
		expect(segmentFill({ zone: 2, fromValue: 70 })).toBe(zoneColor(2));
	});
	it('uses the unzoned fill for prescribed paces and heart rates', () => {
		expect(segmentFill({ zone: null, fromValue: 300 })).toBe(unzonedFill);
	});
	it('keeps unprescribed time neutral', () => {
		expect(segmentFill({ zone: null, fromValue: null })).toBe(unprescribedFill);
	});
});

describe('zoneName', () => {
	it('names known zones and returns null without one', () => {
		expect(zoneName(4)).toBe('Z4 threshold');
		expect(zoneName(null)).toBeNull();
	});
});

describe('zoneFill', () => {
	it('is the zone colour at a translucent alpha for chart bands', () => {
		expect(zoneFill(2)).toMatch(/^rgba\(\d+, \d+, \d+, 0\.16\)$/);
		expect(zoneFill(2)).not.toBe(zoneColor(2));
	});
});
