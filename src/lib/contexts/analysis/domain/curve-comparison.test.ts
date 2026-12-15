// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import { curveComparison } from './activity-detail';

const day = 86_400_000;
const ride = (id: string, at: number | null, curve: [number, number][], extra = {}) => ({
	id,
	sport: 'ride',
	recordedAt: at,
	performance: {
		tss: null,
		loadMethod: 'none' as const,
		powerCurve: curve.map(([seconds, value]) => ({ seconds, value }))
	},
	...extra
});

it('compares each duration with the best of the 42 days before, same sport only', () => {
	const now = ride('now', 100 * day, [
		[5, 800],
		[60, 400],
		[1200, 250]
	]);
	const rows = curveComparison(
		[
			now,
			ride('a', 99 * day, [
				[5, 700],
				[60, 420]
			]),
			ride('b', 70 * day, [[5, 900]]),
			ride('too-old', 57 * day, [[1200, 300]]),
			ride('later', 101 * day, [[1200, 400]]),
			ride('sim', 98 * day, [[1200, 500]], { simulated: true }),
			{ ...ride('run', 98 * day, [[1200, 500]]), sport: 'run' }
		],
		now
	);
	expect(rows).toEqual([
		{ seconds: 5, value: 800, best: 900, bestId: 'b', bestAt: 70 * day },
		{ seconds: 60, value: 400, best: 420, bestId: 'a', bestAt: 99 * day },
		{ seconds: 1200, value: 250, best: null, bestId: null, bestAt: null }
	]);
});

it('has no comparison without a curve, and no bests for an undated activity', () => {
	expect(curveComparison([], ride('x', day, []))).toBeNull();
	const undated = ride('u', null, [[5, 500]]);
	expect(curveComparison([ride('a', day, [[5, 900]])], undated)).toEqual([
		{ seconds: 5, value: 500, best: null, bestId: null, bestAt: null }
	]);
});
