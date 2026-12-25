// SPDX-License-Identifier: Apache-2.0
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parseRgb, recordPaint, RECORD_TOKENS, type RecordColors } from './paint';

const colors = (over: Partial<RecordColors> = {}): RecordColors => ({
	vinyl: '#1b0b22',
	fine: 'rgb(255 255 255 / 0.05)',
	hub: '#3d2248',
	land: '#d1ddc4',
	track: '#14202b',
	me: '#1c5ee0',
	mark: '#ffffff',
	on: '#6d4489',
	under: '#2662cd',
	over: '#c9362c',
	zone0: '#a99bb4',
	zone1: '#9d8fb5',
	zone2: '#5fa8ee',
	zone3: '#5fcf94',
	zone4: '#f3c04a',
	zone5: '#ff9350',
	zone6: '#ff6257',
	zone7: '#d17af0',
	road1: '#5fcf94',
	road2: '#f3c04a',
	road3: '#ff9350',
	road4: '#ff5a6e',
	...over
});

describe('parseRgb', () => {
	it('parses #rrggbb and #rgb', () => {
		expect(parseRgb('#6d4489')).toEqual([109, 68, 137]);
		expect(parseRgb('#fff')).toEqual([255, 255, 255]);
		expect(parseRgb('  #2662cd ')).toEqual([38, 98, 205]);
	});

	it('falls back to black for shapes it does not know', () => {
		expect(parseRgb('rgb(1 2 3)')).toEqual([0, 0, 0]);
		expect(parseRgb('CanvasText')).toEqual([0, 0, 0]);
		expect(parseRgb('')).toEqual([0, 0, 0]);
	});
});

describe('recordPaint', () => {
	it('paints a workout disc with the zone tones and the label colors as channels', () => {
		const paint = recordPaint(colors(), false);
		expect(paint.tones).toEqual([
			'#a99bb4',
			'#9d8fb5',
			'#5fa8ee',
			'#5fcf94',
			'#f3c04a',
			'#ff9350',
			'#ff6257',
			'#d17af0'
		]);
		expect(paint.vinyl).toBe('#1b0b22');
		expect(paint.hub).toBe('#3d2248');
		expect(paint.mark).toBe('#ffffff');
		expect(paint.map).toEqual({ land: '#d1ddc4', track: '#14202b', me: '#1c5ee0' });
		expect(paint.labels).toEqual({ on: [109, 68, 137], under: [38, 98, 205], over: [201, 54, 44] });
	});

	it('paints a course disc with the road bands, tone 0 staying neutral', () => {
		const paint = recordPaint(colors(), true);
		expect(paint.tones).toEqual(['#a99bb4', '#5fcf94', '#f3c04a', '#ff9350', '#ff5a6e']);
	});
});

describe('RECORD_TOKENS', () => {
	it('names the tokens base.css defines', () => {
		const css = readFileSync('src/routes/base.css', 'utf8');
		expect(Object.values(RECORD_TOKENS).filter((token) => !css.includes(`${token}:`))).toEqual([]);
		expect(new Set(Object.values(RECORD_TOKENS)).size).toBe(Object.keys(RECORD_TOKENS).length);
	});
});
