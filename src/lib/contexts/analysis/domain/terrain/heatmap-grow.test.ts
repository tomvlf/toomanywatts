// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import {
	createGrowDrawing,
	type GrowColours,
	type GrowFrame,
	type GrowRoads
} from './heatmap-grow';
import { OVERVIEW_UNITS } from './heatmap-overview';

const colours: GrowColours = {
	heat: [
		[100, 0, 0],
		[200, 0, 0],
		[250, 0, 0]
	],
	fresh: [0, 255, 0]
};
/** A picture of 40 by 20 pixels on the corner of the world; coordinates are its pixels. */
const frame: GrowFrame = {
	left: 0,
	top: 0,
	scale: 1000,
	width: 40,
	height: 20,
	density: 1,
	known: 0,
	shown: 1
};
type Run = { points: [number, number][]; fresh?: boolean };
function roads(runs: Run[]): GrowRoads {
	const starts: number[] = [];
	const coords: number[] = [];
	for (const { points } of runs) {
		starts.push(coords.length / 2);
		for (const [x, y] of points)
			coords.push(...[x, y].map((v) => Math.round(((v + 0.5) / 1000) * OVERVIEW_UNITS)));
	}
	return {
		coords: Int32Array.from(coords),
		starts: Uint32Array.from(starts),
		fresh: Uint8Array.from(runs, (run) => (run.fresh ? 1 : 0))
	};
}
const flat = (y: number, fresh = false): Run => ({
	points: [
		[5, y],
		[30, y]
	],
	fresh
});
/** Colour and opacity of one pixel. */
const pixel = (pixels: Uint8ClampedArray, x: number, y: number, width = 40) => [
	...pixels.slice((y * width + x) * 4, (y * width + x) * 4 + 4)
];
const NOTHING = [0, 0, 0, 0];
const ONCE = [100, 0, 0, 255];
const NEW = [0, 255, 0, 255];

describe('createGrowDrawing', () => {
	it('draws a road ridden once in the first colour, and nothing beside it', () => {
		const pixels = createGrowDrawing(roads([flat(10)]), colours).draw(frame);
		expect(pixel(pixels, 5, 10)).toEqual(ONCE);
		expect(pixel(pixels, 29, 10)).toEqual(ONCE);
		expect(pixel(pixels, 15, 11)).toEqual(NOTHING);
		expect(pixel(pixels, 35, 10)).toEqual(NOTHING);
	});

	it('colours by how often a road was ridden, and draws a busy road wider', () => {
		const often = Array.from({ length: 70 }, () => flat(10));
		const pixels = createGrowDrawing(roads([...often, flat(16), flat(16)]), colours).draw({
			...frame,
			shown: 72
		});
		expect(pixel(pixels, 15, 10)).toEqual([250, 0, 0, 255]);
		expect(pixel(pixels, 15, 11)).toEqual([250, 0, 0, 255]);
		expect(pixel(pixels, 15, 12)).toEqual(NOTHING);
		const [twice] = pixel(pixels, 15, 16);
		expect(twice).toBeGreaterThan(100);
		expect(twice).toBeLessThan(200);
		expect(pixel(pixels, 15, 17)).toEqual(NOTHING);
	});

	it('lights up road that is new in the shown month only', () => {
		const drawing = createGrowDrawing(roads([flat(5, true), flat(12, true)]), colours);
		const first = drawing.draw(frame);
		expect(pixel(first, 15, 5)).toEqual(NEW);
		expect(pixel(first, 15, 4)).toEqual(NEW);
		expect(pixel(first, 15, 12)).toEqual(NOTHING);
		const second = drawing.draw({ ...frame, known: 1, shown: 2 });
		expect(pixel(second, 15, 5)).toEqual(ONCE);
		expect(pixel(second, 15, 4)).toEqual(NOTHING);
		expect(pixel(second, 15, 12)).toEqual(NEW);
	});

	it('gives the same picture stepping forward, jumping, and going back', () => {
		const all = roads([flat(5, true), flat(5), flat(12, true), flat(5), flat(8, true)]);
		const stepped = createGrowDrawing(all, colours);
		for (let shown = 1; shown <= 5; shown++) stepped.draw({ ...frame, known: shown - 1, shown });
		stepped.draw({ ...frame, known: 1, shown: 2 });
		const now = { ...frame, known: 2, shown: 4 };
		const direct = createGrowDrawing(all, colours).draw(now).slice();
		expect(stepped.draw(now)).toEqual(direct);
	});

	it('starts again for another view and another size', () => {
		const drawing = createGrowDrawing(roads([flat(10)]), colours);
		drawing.draw(frame);
		const moved = drawing.draw({ ...frame, top: 4 / 1000 });
		expect(pixel(moved, 15, 6)).toEqual(ONCE);
		expect(pixel(moved, 15, 10)).toEqual(NOTHING);
		const smaller = drawing.draw({ ...frame, width: 20 });
		expect(smaller).toHaveLength(20 * 20 * 4);
		expect(pixel(smaller, 15, 10, 20)).toEqual(ONCE);
	});

	it('counts a ride once per pixel when the map is zoomed out', () => {
		const wiggle: Run = {
			points: Array.from({ length: 60 }, (_, i) => [10 + (i % 5) * 0.05, 10 + i * 0.001])
		};
		expect(pixel(createGrowDrawing(roads([wiggle]), colours).draw(frame), 10, 10)).toEqual(ONCE);
	});

	it('draws nothing before the first month', () => {
		const pixels = createGrowDrawing(roads([flat(10, true)]), colours).draw({ ...frame, shown: 0 });
		expect(pixels.every((v) => v === 0)).toBe(true);
	});
});
