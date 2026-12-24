// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import { panBy, zoomScale } from '../map/viewport';
import { landPatches, landPlace, LAND_SIZE, LAND_WIDTH } from './land';

const area = (corners: readonly number[]) => {
	let twice = 0;
	for (let i = 0; i < corners.length; i += 2) {
		const next = (i + 2) % corners.length;
		twice += corners[i] * corners[next + 1] - corners[next] * corners[i + 1];
	}
	return Math.abs(twice) / 2;
};

it('fills the square exactly, so it repeats without a gap or an overlap', () => {
	const patches = landPatches(4);
	expect(patches).toHaveLength(256);
	const covered = patches.reduce((sum, patch) => sum + area(patch.corners), 0);
	expect(covered).toBeCloseTo(LAND_SIZE ** 2, 3);
	expect(new Set(patches.map((patch) => patch.tone))).toEqual(new Set([0, 1, 2, 3]));
	expect(landPatches(4)).toEqual(patches);
});

it('sticks to the ground and keeps its patches about the same size at every zoom', () => {
	const size = { width: 390, height: 600 };
	const view = { x: 0.51, y: 0.33, scale: zoomScale(11) };
	const here = landPlace(view, size);
	const there = landPlace(panBy(view, 25, -40, size, zoomScale(14)), size);
	const width = LAND_WIDTH * here.scale;
	const moved = (a: number, b: number) => (((b - a) % width) + width) % width;
	expect(moved(here.x, there.x)).toBeCloseTo(25);
	expect(moved(here.y, there.y)).toBeCloseTo(width - 40);
	for (let zoom = 3; zoom < 14; zoom += 0.3) {
		const { x, y, scale } = landPlace({ ...view, scale: zoomScale(zoom) }, size);
		expect(scale).toBeGreaterThanOrEqual(1);
		expect(scale).toBeLessThan(2);
		// The ground is one square larger than the map, so it covers it from corner to corner.
		expect(Math.max(x, y)).toBeLessThanOrEqual(0);
		expect(x + (size.width + LAND_WIDTH) * scale).toBeGreaterThanOrEqual(size.width);
		expect(y + (size.height + LAND_WIDTH) * scale).toBeGreaterThanOrEqual(size.height);
	}
});
