// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import { buildHeatmapLineIndex, mercator } from './heatmap-lines';
import {
	densityToRgba,
	HEAT_SATURATION_PASSES,
	lineTileDensity,
	lineWidthForZoom,
	prepareLineIndex,
	renderLineTile,
	type HeatColours
} from './heatmap-tiles';

const COLOURS: HeatColours = { low: [250, 150, 90], high: [200, 40, 0] };

/** An east-west street of `n` fixes about 8 m apart. */
const street = (lat: number, n = 300, lng = 4.35): number[] =>
	Array.from({ length: n }, (_, i) => [lat, lng + i * 0.000114]).flat();

/** The tile that holds a point at zoom z, and the point's pixel inside it. */
function tileAt(lat: number, lng: number, z: number) {
	const [x, y] = mercator(lat, lng);
	const px = x * 256 * 2 ** z;
	const py = y * 256 * 2 ** z;
	return {
		x: Math.floor(px / 256),
		y: Math.floor(py / 256),
		px: Math.floor(px % 256),
		py: Math.floor(py % 256)
	};
}

function prepared(lines: number[][]) {
	const index = buildHeatmapLineIndex({ sport: 'ride' }, lines);
	if (!index.ok) throw Error(index.error);
	return prepareLineIndex(index.value);
}

describe('lineTileDensity', () => {
	it('draws a ride as a thin line through its own pixels only', () => {
		const at = tileAt(50.85, 4.36, 15);
		const density = lineTileDensity(prepared([street(50.85)]), 15, at.x, at.y);
		// The street's row is drawn; a row ten pixels away is untouched.
		const row = (r: number) => density.slice(r * 256, r * 256 + 256);
		expect(Math.max(...row(at.py))).toBeGreaterThanOrEqual(1);
		expect(Math.max(...row(at.py + 10))).toBe(0);
		// Thin: at zoom 15 three pixels wide, plus at most one row of GPS wobble.
		let drawnRows = 0;
		for (let r = 0; r < 256; r++) if (Math.max(...row(r)) > 0) drawnRows++;
		expect(drawnRows).toBeLessThanOrEqual(4);
	});

	it('counts one pass per ride, so a road ridden three times counts three', () => {
		const at = tileAt(50.85, 4.36, 14);
		const once = lineTileDensity(prepared([street(50.85)]), 14, at.x, at.y);
		const thrice = lineTileDensity(
			prepared([street(50.85), street(50.85), street(50.85)]),
			14,
			at.x,
			at.y
		);
		const pixel = at.py * 256 + at.px;
		expect(once[pixel]).toBe(1);
		expect(thrice[pixel]).toBe(3);
	});

	it('leaves a tile away from every ride empty', () => {
		const at = tileAt(50.85, 4.36, 14);
		const density = lineTileDensity(prepared([street(50.85)]), 14, at.x, at.y + 5);
		expect(density.every((value) => value === 0)).toBe(true);
	});

	it('draws the same ride at a whole-country zoom from the coarse band', () => {
		const at = tileAt(50.85, 4.36, 7);
		const density = lineTileDensity(prepared([street(50.85)]), 7, at.x, at.y);
		expect(density.some((value) => value > 0)).toBe(true);
	});

	it('draws nothing from an empty index', () => {
		expect(lineTileDensity(prepareLineIndex({ bands: [] }), 10, 0, 0).every((v) => v === 0)).toBe(
			true
		);
	});
});

it('widens lines with the zoom', () => {
	expect([5, 9, 12, 13, 18].map(lineWidthForZoom)).toEqual([1, 2, 2, 3, 3]);
});

describe('densityToRgba', () => {
	it('keeps untouched pixels transparent and ramps from fewer to more activities', () => {
		const rgba = densityToRgba(Float32Array.from([0, 1, HEAT_SATURATION_PASSES, 500]), COLOURS);
		expect([...rgba.slice(0, 4)]).toEqual([0, 0, 0, 0]);
		expect([...rgba.slice(4, 8)]).toEqual([250, 150, 90, 140]);
		expect([...rgba.slice(8, 12)]).toEqual([200, 40, 0, 255]);
		expect([...rgba.slice(12, 16)]).toEqual([200, 40, 0, 255]);
	});

	it('gives a busier road a stronger colour than a quiet one', () => {
		const rgba = densityToRgba(Float32Array.from([2, 8]), COLOURS);
		expect(rgba[7]).toBeGreaterThan(rgba[3]);
	});
});

it('renders one tile as RGBA bytes of the tile size', () => {
	const at = tileAt(50.85, 4.36, 14);
	expect(renderLineTile(prepared([street(50.85)]), 14, at.x, at.y, COLOURS)).toHaveLength(
		256 * 256 * 4
	);
});
