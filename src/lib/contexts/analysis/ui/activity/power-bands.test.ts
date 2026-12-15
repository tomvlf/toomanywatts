// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import { bandRange, bandsTakeaway, share } from './power-bands';
import type { PowerBands } from '../../application/queries/activity-detail';

const bands: PowerBands = {
	totalMinutes: 60,
	bands: [
		{
			id: 'z1z2',
			zone: 'Z1-Z2',
			name: 'Recovery and endurance',
			fromPercent: null,
			toPercent: 75,
			minutes: 30
		},
		{ id: 'z3', zone: 'Z3', name: 'Tempo', fromPercent: 75, toPercent: 90, minutes: 12 },
		{ id: 'z4', zone: 'Z4', name: 'Threshold', fromPercent: 90, toPercent: 105, minutes: 13 },
		{
			id: 'z5plus',
			zone: 'Z5+',
			name: 'VO2max and above',
			fromPercent: 105,
			toPercent: null,
			minutes: 5
		}
	]
};

it('labels band ranges in percent of FTP, with watts when the FTP is known', () => {
	expect(bands.bands.map((band) => bandRange(band, null))).toEqual([
		'up to 75% FTP',
		'76-90% FTP',
		'91-105% FTP',
		'above 105% FTP'
	]);
	expect(bandRange(bands.bands[1], 250)).toBe('76-90% FTP · 188-225 W');
	expect(bandRange(bands.bands[0], 250)).toBe('up to 75% FTP · up to 187 W');
	expect(bandRange(bands.bands[3], 250)).toBe('above 105% FTP · above 262 W');
});

it('states the dominant band and its share of the time with power', () => {
	expect(share(bands.bands[0], bands)).toBe(50);
	expect(bandsTakeaway(bands)).toBe(
		'Most time in Z1-Z2 Recovery and endurance: 30:00 of 1:00:00 with power (50%).'
	);
	expect(bandsTakeaway({ ...bands, totalMinutes: 0 })).toBe('No time with measured power.');
	expect(share(bands.bands[0], { ...bands, totalMinutes: 0 })).toBe(0);
});
