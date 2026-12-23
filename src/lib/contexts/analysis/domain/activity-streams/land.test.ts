// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import { LAND_LEVELS, land, type LandBand } from './land';

const slope = [
	{ x: -0.5, y: 0, alt: 100 },
	{ x: 0, y: 0.1, alt: 200 },
	{ x: 0.5, y: 0, alt: 400 }
];

/** Filled area of a band, from its polygons. */
function area({ areas }: LandBand) {
	let total = 0;
	for (let i = 0; i < areas.length;) {
		const count = areas[i++];
		let twice = 0;
		for (let j = 0; j < count; j++) {
			const next = (j + 1) % count;
			twice +=
				areas[i + j * 2] * areas[i + next * 2 + 1] - areas[i + next * 2] * areas[i + j * 2 + 1];
		}
		total += Math.abs(twice) / 2;
		i += count * 2;
	}
	return total;
}

describe('land', () => {
	it('stacks bands that get smaller with height, each with a contour line', () => {
		const made = land(slope);
		const bands = made?.bands ?? [];
		expect(bands.map(({ level }) => level)).toEqual(
			Array.from({ length: LAND_LEVELS - 1 }, (_, i) => i + 1)
		);
		const sizes = bands.map(area);
		sizes.slice(1).forEach((size, i) => expect(size).toBeLessThan(sizes[i]));
		expect(bands.every(({ lines }) => lines.length > 0 && lines.length % 4 === 0)).toBe(true);
	});

	it('keeps the high ground on the side the ride measured it', () => {
		const highest = land(slope)!.bands.at(-1)!;
		let sum = 0;
		let count = 0;
		for (let i = 0; i < highest.lines.length; i += 2) {
			sum += highest.lines[i];
			count++;
		}
		expect(sum / count).toBeGreaterThan(0.2);
	});

	it('runs past any screen, and the edge repeats the ground beside it', () => {
		const reach = Math.max(...Array.from(land(slope)!.bands[0].areas, Math.abs));
		expect(reach).toBeGreaterThan(10);
	});

	it('invents nothing: no altitudes give no land, level ground gives no bands', () => {
		expect(land([])).toBeNull();
		expect(land([{ x: 0, y: 0, alt: Number.NaN }, slope[0]])).toBeNull();
		expect(land(slope.map((point) => ({ ...point, alt: 12 })))).toEqual({ bands: [] });
	});
});
