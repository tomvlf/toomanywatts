// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import { bestMeanPower } from './load-math';

const series = (values: (number | null)[], start = 0) =>
	values.map((value, i) => ({ at: start + i * 1000, value }));

it('finds the best mean over consecutive seconds, measured zeroes included', () => {
	expect(bestMeanPower(series([100, 200, 300, 0, 400]), 2)).toBe(250);
	expect(bestMeanPower(series([0, 0, 0]), 3)).toBe(0);
});

it('never bridges a dropout or a time step other than one second', () => {
	expect(bestMeanPower(series([300, null, 300, 300]), 3)).toBeNull();
	const paused = [...series([300, 300]), ...series([300, 300], 5000)];
	expect(bestMeanPower(paused, 3)).toBeNull();
	expect(bestMeanPower(paused, 2)).toBe(300);
	expect(bestMeanPower([], 1)).toBeNull();
});
