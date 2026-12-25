// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import { mercator, simplifyIndices } from './mercator';

describe('mercator', () => {
	it('maps the origin to the centre and clamps the poles', () => {
		expect(mercator(0, 0)).toEqual([0.5, 0.5]);
		expect(mercator(0, 180)[0]).toBe(1);
		expect(mercator(90, 0)[1]).toBeCloseTo(0, 6);
		expect(mercator(-90, 0)[1]).toBeCloseTo(1, 6);
	});
});

describe('simplifyIndices', () => {
	it('drops points within the tolerance and keeps a real corner', () => {
		const xs = [0, 1, 2, 3, 3, 3];
		const ys = [0, 0.01, 0, 0, 1, 2];
		expect(simplifyIndices(xs, ys, 0.1)).toEqual([0, 3, 5]);
	});

	it('keeps short lines whole', () => {
		expect(simplifyIndices([0], [0], 1)).toEqual([0]);
		expect(simplifyIndices([0, 1], [0, 1], 1)).toEqual([0, 1]);
	});
});
