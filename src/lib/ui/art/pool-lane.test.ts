// SPDX-License-Identifier: Apache-2.0
import { afterEach, expect, it, vi } from 'vitest';
import { fakeOffscreen } from './canvas.fixture';
import { POOLLANE } from './pool-lane.js';

afterEach(() => vi.unstubAllGlobals());

it.each([
	[390, 120, 2],
	[320, 84, 3],
	[1180, 150, 1]
])('paints every lane of %i by %i in the size of the page', (w, h, q) => {
	for (const at of [0, 1, 5])
		for (const near of [true, false]) {
			fakeOffscreen();
			const lane = POOLLANE.lane({ w, h, q, at, near, line: h * 0.6 });
			expect([lane.width, lane.height]).toEqual([w * q, h * q]);
		}
});
