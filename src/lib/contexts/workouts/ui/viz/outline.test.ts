// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import { outlinePaths } from './outline';

describe('outlinePaths', () => {
	it('draws width by time and height by effort, one path per zone', () => {
		const paths = outlinePaths({ outline: '2(60@60 60@120)', sport: 'ride' }, 80, 10);
		expect(paths.map(({ d }) => d)).toEqual([
			'M0 10V6L20 6V10zM40 10V6L60 6V10z',
			'M20 10V2L40 2V10zM60 10V2L80 2V10z'
		]);
		expect(new Set(paths.map(({ fill }) => fill)).size).toBe(2);
	});

	it('slopes a ramp and keeps the hardest sprint inside the box', () => {
		const [ramp] = outlinePaths({ outline: '60@30~60', sport: 'ride' }, 100, 10);
		expect(ramp!.d).toBe('M0 10V8L100 6V10z');
		const [sprint] = outlinePaths({ outline: '10@400', sport: 'ride' }, 100, 10);
		expect(sprint!.d).toBe('M0 10V0L100 0V10z');
	});

	it('gives sweet spot its own color and leaves a gap only between wide steps', () => {
		const paths = outlinePaths({ outline: '50@90 50@50 1@50', sport: 'ride' }, 101, 12, 2);
		expect(paths[0]).toEqual({
			fill: 'var(--color-library-zone-sweet)',
			d: 'M0 12V4.8L48 4.8V12z'
		});
		expect(paths[1]!.d).toBe('M50 12V8L98 8V12zM100 12V8L101 8V12z');
	});

	it('draws nothing without a readable outline', () => {
		expect(outlinePaths({ outline: null, sport: 'ride' }, 80, 10)).toEqual([]);
		expect(outlinePaths({ outline: 'oops', sport: 'ride' }, 80, 10)).toEqual([]);
	});
});
