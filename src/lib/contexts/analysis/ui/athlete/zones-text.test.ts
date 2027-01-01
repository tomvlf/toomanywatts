// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import type { TrainingZone } from '../../application/dto';
import { zoneRangeShort } from './zones-text';

const zone = (low: number | null, high: number | null): TrainingZone => ({
	id: '4',
	name: 'Threshold',
	low,
	high
});

describe('zoneRangeShort', () => {
	it('writes power and heart rate without units, open ends as < and >', () => {
		expect(zoneRangeShort('power', zone(228, 264))).toBe('228–264');
		expect(zoneRangeShort('power', zone(null, 137))).toBe('< 137');
		expect(zoneRangeShort('power', zone(378, null))).toBe('> 378');
		expect(zoneRangeShort('heartRate', zone(170, 174))).toBe('170–174');
	});
	it('writes pace fastest to slowest, slower as > and faster as <', () => {
		expect(zoneRangeShort('pace', zone(286, 270))).toBe('4:30–4:46');
		expect(zoneRangeShort('pace', zone(null, 348))).toBe('> 5:48');
		expect(zoneRangeShort('pace', zone(250, null))).toBe('< 4:10');
	});
});
