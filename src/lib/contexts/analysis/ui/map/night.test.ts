// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import { darken, nightShare, nightSteps } from './night';

const colours = { ground: [32, 18, 47], names: [195, 174, 222] } as const;
const steps = nightSteps(colours);
const night = (...pixel: number[]) => {
	const pixels = new Uint8ClampedArray(pixel);
	darken(pixels, steps);
	return [...pixels];
};

describe('night colours for map tiles', () => {
	it('turns white into the ground and black into the colour of names', () => {
		expect(night(255, 255, 255, 255)).toEqual([...colours.ground, 255]);
		expect(night(0, 0, 0, 255)).toEqual([...colours.names, 255]);
	});

	it('never goes back: darker on the tile is always lighter at night', () => {
		const shares = Array.from({ length: 256 }, (_, i) => nightShare(1 - i / 255));
		expect(shares[0]).toBe(0);
		expect(shares[255]).toBe(1);
		for (let i = 1; i < 256; i++) expect(shares[i]).toBeGreaterThanOrEqual(shares[i - 1]);
	});

	it('keeps clear pixels clear, so the land under a broken tile shows', () => {
		expect(night(0, 0, 0, 0)[3]).toBe(0);
	});
});
