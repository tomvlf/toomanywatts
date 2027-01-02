// SPDX-License-Identifier: Apache-2.0
import { afterEach, describe, expect, it, vi } from 'vitest';
import { fakeCanvas, fakeOffscreen } from './canvas.fixture';
import { EMPTYLANDS, type EmptyName } from './empty-lands.js';
import { ROUTELAND } from './route-land.js';
import { ROUTES } from './routes.js';

afterEach(() => vi.unstubAllGlobals());

/** A small phone, a phone, a phone on its side, a tablet and a computer, and where the words end. */
const PAGES = [
	[360, 560, 236],
	[390, 735, 256],
	[768, 338, 236],
	[768, 960, 190],
	[1250, 850, 245]
] as const;
const NAMES: readonly EmptyName[] = ['room', 'night', 'meeting', 'ending', 'crossing'];
const picture = { width: 760, height: 848 } as ImageBitmap;

describe.each(PAGES)('a page of %i by %i', (w, h, low) => {
	it.each(NAMES)('gets the picture "%s" in its own size', (name) => {
		for (const sport of ['ride', 'run'])
			for (const pictures of [
				[picture, picture],
				[null, null]
			]) {
				fakeOffscreen();
				const made = EMPTYLANDS.paint({ name, w, h, q: 0.5, low, right: w * 0.6, sport }, pictures);
				expect([made.width, made.height]).toEqual([Math.round(w * 0.5), Math.round(h * 0.5)]);
			}
	});
});

/** A route as points over the width: hills, one long climb, and a flat road. */
const ROUTE_SHAPES = {
	hills: (u: number) => 200 + 90 * Math.sin(u * 20),
	climb: (u: number) => 320 - 200 * u,
	flat: () => 300
};
describe.each(Object.entries(ROUTE_SHAPES))('a route with %s', (_, height) => {
	const list = Array.from({ length: 60 }, (_, i) => [20 + i * 6, height(i / 59)] as const);
	const route = { w: 390, h: 421, list, way: 387 };

	it('is painted on two sheets', () => {
		fakeOffscreen();
		const sheets = ROUTELAND.paint({ ...route, q: 0.5 });
		expect(sheets.map(({ width, height }) => [width, height])).toEqual([
			[195, 211],
			[195, 211]
		]);
	});

	it('shows you only when the chosen part has room for you', () => {
		/** How often your picture is drawn on the part from a to b. */
		const drawn = (a: number, b: number) => {
			const { ctx, calls } = fakeCanvas();
			ROUTES.part(ctx, { ...route, a, b }, picture);
			return calls.filter(({ name }) => name === 'drawImage').length;
		};
		expect(drawn(20, 370)).toBe(1);
		expect(drawn(200, 210)).toBe(0);
		expect(drawn(20, 20)).toBe(0);
	});
});
