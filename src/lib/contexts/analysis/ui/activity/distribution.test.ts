// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import { distributionTakeaway, driftTakeaway, heartRateDrift, visibleBins } from './distribution';

const bin = (
	from: number,
	seconds: number,
	hrEarly: number | null = null,
	hrLate: number | null = null,
	earlySeconds = 0,
	lateSeconds = 0
) => ({ from, to: from + 25, seconds, hrEarly, hrLate, earlySeconds, lateSeconds });

it('trims empty bins at the ends and names where the most time went', () => {
	const bins = [bin(0, 0), bin(25, 30), bin(50, 0), bin(75, 90), bin(100, 0)];
	expect(visibleBins(bins).map((b) => b.from)).toEqual([25, 50, 75]);
	expect(visibleBins([bin(0, 0)])).toEqual([]);
	expect(distributionTakeaway(bins)).toBe('Most time at 75-100 W: 1:30 of 2:00 with power.');
	expect(distributionTakeaway([])).toBe('No power was recorded.');
});

it('weights the heart-rate difference by matched seconds and leaves coasting out', () => {
	const bins = [
		bin(0, 400, 100, 160, 200, 200),
		bin(200, 400, 140, 150, 200, 200),
		bin(225, 200, 150, 154, 100, 300)
	];
	// (200 * 10 + 100 * 4) / 300 = 8
	expect(heartRateDrift(bins)).toBe(8);
	expect(driftTakeaway(bins)).toBe(
		'At the same power, heart rate averaged 8 bpm higher in the second half than in the first.'
	);
	expect(driftTakeaway([bin(200, 400, 150, 145, 300, 300)])).toContain('5 bpm lower');
	expect(driftTakeaway([bin(200, 400, 150, 150.2, 300, 300)])).toBe(
		'At the same power, heart rate was the same in both halves.'
	);
	expect(heartRateDrift([bin(200, 100, 140, 150, 50, 50)])).toBeNull();
	expect(driftTakeaway([])).toBe(
		'Too little time at the same power in both halves to compare heart rate.'
	);
});
