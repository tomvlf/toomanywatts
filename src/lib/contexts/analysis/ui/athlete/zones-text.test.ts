// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import type { TrainingZone } from '../../application/dto';
import { bpmRange, paceRange, wattsRange, zoneRange, zoneRangeShort } from './zones-text';

const zone = (low: number | null, high: number | null): TrainingZone => ({
	id: '4',
	name: 'Threshold',
	low,
	high
});

describe('bpmRange', () => {
	it('reads a closed range, an open low end and an open high end', () => {
		expect(bpmRange(zone(170, 174))).toBe('170–174 bpm');
		expect(bpmRange(zone(null, 137))).toBe('up to 137 bpm');
		expect(bpmRange(zone(180, null))).toBe('180 bpm and up');
	});
});

describe('wattsRange', () => {
	it('reads a closed range, an open low end and an open high end', () => {
		expect(wattsRange(zone(228, 264))).toBe('228–264 W');
		expect(wattsRange(zone(null, 137))).toBe('up to 137 W');
		expect(wattsRange(zone(378, null))).toBe('378 W and up');
	});
});

describe('paceRange', () => {
	it('reads slowest to fastest, with open ends in words', () => {
		expect(paceRange(zone(286, 270))).toBe('4:46–4:30 min/km');
		expect(paceRange(zone(null, 348))).toBe('slower than 5:48 min/km');
		expect(paceRange(zone(250, null))).toBe('faster than 4:10 min/km');
	});
});

describe('zoneRange', () => {
	it('picks the words of the kind', () => {
		expect(zoneRange('power', zone(1, 2))).toBe('1–2 W');
		expect(zoneRange('heartRate', zone(1, 2))).toBe('1–2 bpm');
		expect(zoneRange('pace', zone(300, 240))).toBe('5:00–4:00 min/km');
	});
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
