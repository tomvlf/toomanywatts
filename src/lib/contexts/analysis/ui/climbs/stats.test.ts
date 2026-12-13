// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import type { StoredClimb } from '../../application/dto';
import { climbStats } from './stats';

const climb = (over: Partial<StoredClimb>): StoredClimb => ({
	id: 'c',
	trackId: 't',
	startIdx: 0,
	endIdx: 10,
	startM: 0,
	endM: 1000,
	lengthM: 1000,
	gain: 60,
	loss: 0,
	avgGrade: 6,
	steepest100: { lengthM: 100, grade: 9, startM: 200, endM: 300 },
	steepest500: null,
	steepest1000: null,
	fiets: 0.4,
	category: 'Cat 4',
	polyline: [],
	...over
});

describe('climbStats', () => {
	it('summarizes count, total net rise, longest, steepest and hardest category', () => {
		expect(
			climbStats([
				climb({ id: 'a', lengthM: 1200, gain: 80, loss: 5, category: 'Cat 3' }),
				climb({
					id: 'b',
					lengthM: 4000,
					gain: 300,
					loss: 20,
					steepest100: { lengthM: 100, grade: 12.4, startM: 0, endM: 100 },
					category: 'Cat 1'
				}),
				climb({ id: 'c', lengthM: 600, gain: 40, loss: 0, category: null })
			])
		).toEqual({ count: 3, riseM: 395, longestM: 4000, steepestGrade: 12.4, hardest: 'Cat 1' });
	});
	it('ranks HC above the numbered categories', () => {
		expect(climbStats([climb({ category: 'Cat 2' }), climb({ category: 'HC' })]).hardest).toBe(
			'HC'
		);
	});
	it('reports zero climbs as a measured zero and leaves the rest missing', () => {
		expect(climbStats([])).toEqual({
			count: 0,
			riseM: 0,
			longestM: null,
			steepestGrade: null,
			hardest: null
		});
	});
	it('keeps steepness missing when no climb measured a 100 m window', () => {
		const stats = climbStats([climb({ steepest100: null, category: null })]);
		expect(stats.steepestGrade).toBeNull();
		expect(stats.hardest).toBeNull();
	});
});
