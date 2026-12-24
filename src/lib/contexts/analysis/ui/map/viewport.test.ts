// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import {
	between,
	clampView,
	fitBox,
	panBy,
	placement,
	zoomAt,
	zoomScale,
	type MapView
} from './viewport';

const size = { width: 400, height: 800 };
const none = { top: 0, right: 0, bottom: 0, left: 0 };
const max = zoomScale(14);
const view: MapView = { x: 0.5, y: 0.35, scale: zoomScale(10) };
/** Where a world point lies on the map. */
const at = (v: MapView, x: number, y: number) => [
	(x - v.x) * v.scale + size.width / 2,
	(y - v.y) * v.scale + size.height / 2
];

describe('fitBox', () => {
	const box = { west: 0.51, east: 0.512, north: 0.33, south: 0.3305 };

	it('shows the whole box, touching the tighter side', () => {
		const fitted = fitBox(box, size, none, max);
		expect(at(fitted, box.west, box.north)[0]).toBeCloseTo(0);
		expect(at(fitted, box.east, box.south)[0]).toBeCloseTo(400);
		expect(at(fitted, 0.511, 0.33025)).toEqual([expect.closeTo(200), expect.closeTo(400)]);
	});

	it('keeps the box clear of the words and buttons', () => {
		const fitted = fitBox(box, size, { top: 200, right: 20, bottom: 40, left: 60 }, max);
		const [left] = at(fitted, box.west, 0.33025);
		const [right, middle] = at(fitted, box.east, 0.33025);
		expect([left, right]).toEqual([expect.closeTo(60), expect.closeTo(380)]);
		expect(middle).toBeCloseTo((200 + 760) / 2);
	});

	it('does not zoom past the limit for a single street, or fail on one point', () => {
		const point = { west: 0.51, east: 0.51, north: 0.33, south: 0.33 };
		expect(fitBox(point, size, none, max)).toEqual({ x: 0.51, y: 0.33, scale: max });
	});
});

it('drags the ground along with the finger', () => {
	const moved = panBy(view, 30, -50, size, max);
	const [x, y] = at(moved, view.x, view.y);
	expect([x, y]).toEqual([expect.closeTo(230), expect.closeTo(350)]);
});

it('zooms around the finger, and stops at both limits', () => {
	const point = { x: 90, y: 700 };
	const [wx, wy] = [view.x + (point.x - 200) / view.scale, view.y + (point.y - 400) / view.scale];
	const closer = zoomAt(view, 3, point, size, max);
	expect(closer.scale).toBeCloseTo(view.scale * 3);
	expect(at(closer, wx, wy)).toEqual([expect.closeTo(90), expect.closeTo(700)]);
	expect(zoomAt(view, 1e9, point, size, max).scale).toBe(max);
	expect(at(zoomAt(view, 1e9, point, size, max), wx, wy)[0]).toBeCloseTo(90);
	expect(zoomAt(view, 1e-9, point, size, max)).toMatchObject({ y: 0.5, scale: 800 });
});

it('never shows beyond the edge of the world', () => {
	expect(clampView({ x: -3, y: 9, scale: 1600 }, size, max)).toEqual({
		x: 0.125,
		y: 0.75,
		scale: 1600
	});
});

it('moves from one view to the next without leaving the way between them', () => {
	const to = { x: 0.52, y: 0.34, scale: zoomScale(13) };
	expect(between(view, to, 0)).toEqual(view);
	expect(between(view, to, 1)).toEqual(to);
	const half = between(view, to, 0.5);
	expect(half.scale).toBeCloseTo(Math.sqrt(view.scale * to.scale));
	expect(half.x).toBeGreaterThan(0.5);
	expect(half.x).toBeLessThan(0.52);
	expect(between(view, { ...to, scale: view.scale }, 0.5).x).toBeCloseTo(0.51);
});

it('places an older picture where its ground is now', () => {
	const now = zoomAt(panBy(view, 40, 10, size, max), 2, { x: 20, y: 30 }, size, max);
	const put = placement({ view, size }, now, size);
	// A point drawn at 120, 300 of the old picture lands where the new view has it.
	const [wx, wy] = [view.x + (120 - 200) / view.scale, view.y + (300 - 400) / view.scale];
	const [x, y] = at(now, wx, wy);
	expect(put.x + 120 * put.scale).toBeCloseTo(x);
	expect(put.y + 300 * put.scale).toBeCloseTo(y);
	expect(placement({ view, size }, view, size)).toEqual({ x: 0, y: 0, scale: 1 });
	// The map grew 100 px wider around the same middle.
	const wider = placement({ view, size }, view, { width: 500, height: 800 });
	expect(wider).toEqual({ x: 50, y: 0, scale: 1 });
});
