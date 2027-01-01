// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import {
	channelName,
	distanceText,
	hundredths,
	paceOf,
	paceOver,
	show,
	signed,
	tenths,
	text,
	whole
} from './sheet-format';

it('writes numbers the way the page reads them', () => {
	expect([whole(1045.6), tenths(28.44), hundredths(0.844)]).toEqual(['1,046', '28.4', '0.84']);
	expect([tenths(-3.14), tenths(-0.04)]).toEqual(['−3.1', '0.0']);
	expect([signed(11.6), signed(-4), signed(0.2)]).toEqual(['+12', '−4', '0']);
});

it('shows a missing value as -- without a unit, never as zero', () => {
	for (const missing of [null, undefined, NaN])
		expect([whole(missing), tenths(missing), hundredths(missing), paceOf(missing)]).toEqual([
			'--',
			'--',
			'--',
			'--'
		]);
	for (const channel of ['power', 'hr', 'speed', 'cadence', 'elevation'] as const)
		expect(text(show(channel, null, false))).toBe('--');
});

it('gives each channel its unit, and pace to sports that read it', () => {
	expect(text(show('power', 244.6, false))).toBe('245 W');
	expect(text(show('hr', 151, false))).toBe('151 bpm');
	expect(text(show('cadence', 89.6, false))).toBe('90 rpm');
	expect(text(show('elevation', 725, false))).toBe('725 m');
	expect(text(show('speed', 29.04, false))).toBe('29.0 km/h');
	expect(text(show('speed', 11.68, 1000))).toBe('5:08 /km');
	expect([channelName('speed', 1000), channelName('speed', false)]).toEqual(['Pace', 'Speed']);
});

it('has no pace for standing still or creeping', () => {
	expect([paceOf(0), paceOf(0.5), paceOf(12)]).toEqual(['--', '--', '5:00']);
});

it('writes a swim over 100 m and its distance in metres', () => {
	expect(paceOver({ unit: 'pace', paceMetres: 100 })).toBe(100);
	expect(paceOver({ unit: 'pace' })).toBe(1000);
	expect([paceOver({ unit: 'watts', paceMetres: 1000 }), paceOver(null)]).toEqual([false, false]);
	expect(text(show('speed', 3.6, 100))).toBe('1:40 /100\u00a0m');
	expect([distanceText(1500, 100), distanceText(1500, 1000), distanceText(null, 100)]).toEqual([
		'1,500 m',
		'1.5 km',
		'--'
	]);
});
