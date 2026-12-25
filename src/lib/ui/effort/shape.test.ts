// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import { effortPaths, zoneFill } from './shape';

const block = (seconds: number, percent: number, zone: number | null, to = percent) => ({
	seconds,
	from: percent,
	to,
	zone
});

describe('effortPaths', () => {
	it('draws width by time and height by effort, one path per zone', () => {
		const steps = [block(60, 60, 2), block(60, 120, 5)];
		expect(effortPaths([...steps, ...steps], 80, 10)).toEqual([
			{ fill: 'var(--color-zone-2)', d: 'M0 10V6L20 6V10zM40 10V6L60 6V10z' },
			{ fill: 'var(--color-zone-5)', d: 'M20 10V2L40 2V10zM60 10V2L80 2V10z' }
		]);
	});

	it('slopes a ramp and keeps the hardest sprint inside the box', () => {
		expect(effortPaths([block(60, 30, 1, 60)], 100, 10)[0]!.d).toBe('M0 10V8L100 6V10z');
		expect(effortPaths([block(10, 400, 7)], 100, 10)[0]!.d).toBe('M0 10V0L100 0V10z');
	});

	it('leaves a gap only between wide steps', () => {
		const paths = effortPaths([block(50, 90, 3), block(50, 50, 1), block(1, 50, 1)], 101, 12, 2);
		expect(paths.map(({ d }) => d)).toEqual([
			'M0 12V4.8L48 4.8V12z',
			'M50 12V8L98 8V12zM100 12V8L101 8V12z'
		]);
	});

	it('draws nothing without steps, and a step without a zone in its own quiet color', () => {
		expect(effortPaths([], 80, 10)).toEqual([]);
		expect(zoneFill(null)).toBe('var(--color-zone-none)');
	});
});
