// SPDX-License-Identifier: Apache-2.0
import { afterEach, describe, expect, it, vi } from 'vitest';
import { routePlane } from '../../application/queries/route-spans';
import {
	MAP_COLORS,
	colorKey,
	drawLand,
	drawRoute,
	drawTiles,
	nearestBucket,
	placeClear,
	placeRoute,
	routeSwatches,
	toScreen,
	type MapColors
} from './sheet-map';
import { sheetSeries } from './sheet-series';
import { recorder, route, timeline } from './sheet-series.fixture';

const pad = { l: 100, r: 20, t: 60, b: 40 };

describe('routeSwatches', () => {
	it('splits gradient at 3, 6 and 9 percent and greys what was not measured', () => {
		const joined = { ...route(6), grade: [-4, 2.9, 3, 6, 9, null] };
		expect(routeSwatches(sheetSeries(timeline(6), joined), 'grade')).toEqual([
			'grade1',
			'grade1',
			'grade2',
			'grade3',
			'grade4',
			'ghost'
		]);
	});

	it('spreads a reading over five steps without letting one spike set the scale', () => {
		const power = Array.from({ length: 100 }, (_, i): number | null => 100 + i);
		power[50] = 2000;
		power[51] = null;
		const swatches = routeSwatches(sheetSeries(timeline(100, { power }), null), 'power');
		expect([swatches[0], swatches[99], swatches[50], swatches[51]]).toEqual([
			'ramp1',
			'ramp5',
			'ramp5',
			'ghost'
		]);
	});

	it('gives an unchanging reading the middle colour', () => {
		const hr = Array(4).fill(140);
		expect(new Set(routeSwatches(sheetSeries(timeline(4, { hr }), null), 'hr'))).toEqual(
			new Set(['ramp3'])
		);
	});
});

it('names both ends of a ramp and every gradient step', () => {
	expect(colorKey('grade').map(([label]) => label)).toEqual([
		'Under 3%',
		'3 to 6%',
		'6 to 9%',
		'Over 9%'
	]);
	expect(colorKey('speed').map(([label]) => label)).toEqual(['Slow', '', '', '', 'Fast']);
	for (const color of ['grade', 'power'] as const)
		for (const [, token] of colorKey(color)) expect(Object.values(MAP_COLORS)).toContain(token);
});

describe('placing the route', () => {
	const square = routePlane([
		{ lat: 50, lng: 4 },
		{ lat: 50.01, lng: 4 },
		{ lat: 50.01, lng: 4.0155 },
		{ lat: 50, lng: 4.0155 }
	])!;

	it('centres it inside the padding at one scale', () => {
		const placement = placeRoute(square, 600, 500, pad);
		const [left, bottom] = toScreen(placement, square[0]!);
		const [right, top] = toScreen(placement, square[2]!);
		expect(bottom - top).toBeCloseTo(400, 0);
		expect(right - left).toBeCloseTo(400, -1);
		expect((left + right) / 2).toBeCloseTo((pad.l + 600 - pad.r) / 2);
	});

	it('lowers it only when it would run under the controls', () => {
		const same = placeRoute(square, 600, 500, pad);
		expect(placeClear(square, [], 600, 500, pad, { width: 0, height: 0 })).toEqual(same);
		expect(placeClear(square, [], 600, 500, pad, { width: 40, height: 100 })).toEqual(same);
		const lowered = placeClear(square, [], 600, 500, pad, { width: 200, height: 100 });
		expect(toScreen(lowered, square[2]!)[1]).toBeGreaterThan(100);
	});

	it('makes room for a climb name as well', () => {
		const corner = { width: 40, height: 60 };
		const same = placeRoute(square, 600, 500, pad);
		expect(placeClear(square, [], 600, 500, pad, corner)).toEqual(same);
		expect(placeClear(square, [2], 600, 500, pad, corner)).not.toEqual(same);
	});

	it('reads the nearest bucket, but nothing far from the route', () => {
		const placement = placeRoute(square, 600, 500, pad);
		const [x, y] = toScreen(placement, square[1]!);
		expect(nearestBucket(square, placement, [x + 5, y - 5])).toBe(1);
		expect(nearestBucket([null, ...square], placement, [x, y])).toBe(2);
		expect(nearestBucket(square, placement, [x + 200, y + 200])).toBeNull();
	});
});

const colors = Object.fromEntries(Object.keys(MAP_COLORS).map((name) => [name, name])) as MapColors;

describe('drawLand', () => {
	const size = { width: 30, height: 20 };
	const placement = { scale: 2, left: 5, top: 6 };
	afterEach(() => vi.unstubAllGlobals());

	it('leaves the ground one plain tint without measured altitudes', () => {
		const { calls, ctx } = recorder();
		drawLand(ctx, size, null, placement, colors);
		expect(calls).toEqual(['fillStyle=land1', 'fillRect 0 0 30 20']);
	});

	it('fills each band in its tint, outlines it, and builds the shapes only once', () => {
		let built = 0;
		const drawn: string[] = [];
		class Path {
			constructor() {
				built++;
			}
			moveTo = (x: number, y: number) => void drawn.push(`M${x},${y}`);
			lineTo = (x: number, y: number) => void drawn.push(`L${x},${y}`);
			closePath = () => void drawn.push('Z');
		}
		vi.stubGlobal('Path2D', Path);
		const land = {
			bands: [
				{
					level: 1,
					areas: Float32Array.from([3, 0, 0, 1, 0, 1, 1]),
					lines: Float32Array.from([0, 0, 1, 1])
				},
				{ level: 8, areas: Float32Array.from([]), lines: Float32Array.from([]) }
			]
		};
		const { calls, ctx } = recorder();
		drawLand(ctx, size, land, placement, colors);
		drawLand(ctx, size, land, placement, colors);
		expect(drawn).toEqual(['M0,0', 'L1,0', 'L1,1', 'Z', 'M0,0', 'L1,1']);
		expect(built).toBe(4);
		expect(calls).toContain('fillStyle=land2');
		expect(calls).toContain('fillStyle=land5');
		expect(calls).toContain('scale 2 2');
	});
});

describe('drawRoute', () => {
	const joined = route(10);
	const positions = joined.positions.map((position, i) => (i === 5 ? null : position));
	const series = sheetSeries(timeline(10), { ...joined, positions });
	const plane = routePlane(positions)!;
	const drawing = {
		width: 400,
		height: 300,
		series,
		plane,
		placement: placeRoute(plane, 400, 300, pad),
		swatches: plane.map(() => 'grade1' as const),
		range: null,
		names: [],
		colors,
		font: 'x'
	};
	const strokes = (calls: string[]) => calls.filter((call) => call === 'stroke').length;

	it('breaks at a GPS gap instead of drawing across it', () => {
		const { calls, ctx } = recorder();
		drawRoute(ctx, drawing);
		// Two pieces, each with its casing.
		expect(strokes(calls)).toBe(4);
	});

	it('greys the rest of the route while a part is selected', () => {
		const { calls, ctx } = recorder();
		drawRoute(ctx, { ...drawing, range: { from: 10, to: 30 } });
		expect(calls).toContain('globalAlpha=0.38');
		expect(calls).toContain('strokeStyle=muted');
		expect(strokes(calls)).toBe(4);
	});

	it('names climbs once when two end on the same spot, and skips one without a fix', () => {
		const { calls, ctx } = recorder();
		const names = [
			{ name: 'Mur du Loup', at: 80 },
			{ name: 'Same spot', at: 81 },
			{ name: 'In the gap', at: 50 }
		];
		drawRoute(ctx, { ...drawing, names });
		const written = calls.filter((call) => call.startsWith('fillText'));
		expect(written).toHaveLength(1);
		expect(written[0]).toContain('Mur du Loup');
		// The start, and a dot for each climb that has a place.
		expect(calls.filter((call) => call.startsWith('arc'))).toHaveLength(6);
	});
});

describe('drawTiles', () => {
	it('draws each tile under the wash, with neighbours sharing the rounded edge', () => {
		const { calls, ctx } = recorder();
		const density = 2;
		const image = {} as CanvasImageSource;
		// Two adjacent tiles: the first ends where the second begins.
		const boxes = [
			{ image, box: { left: 10.3, top: 20.7, size: 100 } },
			{ image, box: { left: 110.3, top: 20.7, size: 100 } }
		];
		drawTiles(ctx, boxes, density, 'wash');
		// Each tile: drawImage then a wash fillRect at the same rounded edges.
		const draws = calls.filter((call) => call.startsWith('drawImage'));
		const fills = calls.filter((call) => call.startsWith('fillRect'));
		expect(draws).toHaveLength(2);
		expect(fills).toHaveLength(2);
		// The first tile's right edge equals the second tile's left edge after rounding.
		const right0 = draws[0].split(' ').slice(1, 5).map(Number);
		const left1 = draws[1].split(' ').slice(1, 5).map(Number);
		expect(right0[0] + right0[2]).toBe(left1[0]);
		// The wash is set before each fillRect.
		expect(calls).toContain('fillStyle=wash');
	});
});
