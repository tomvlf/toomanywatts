// SPDX-License-Identifier: Apache-2.0
import { afterEach, describe, expect, it, vi } from 'vitest';
import { fakeCanvas, fakeOffscreen } from '$lib/ui/art/canvas.fixture';
import { SCENE } from '$lib/ui/art/scene.js';
import type { ClimbName } from '$lib/ui/art/scene-view.js';
import { TIME, type RaceName, type TimeScene } from '$lib/ui/art/time.js';
import { placesFor } from '../../application/queries/time-machine';

afterEach(() => vi.unstubAllGlobals());

const SPORTS = ['ride', 'run', 'swim', 'row'] as const;
const PICTURES = ['numbers', 'power', 'bottles'] as const;
/** A phone, a low phone, a phone on its side, a tall tablet and a wide page; `low` is where the words end. */
const SIZES = {
	phone: { w: 390, h: 480, low: 130, q: 1 },
	small: { w: 360, h: 280, low: 92, q: 1 },
	side: { w: 420, h: 340, low: 96, q: 1 },
	tall: { w: 390, h: 1110, low: 150, q: 1 },
	wide: { w: 1070, h: 900, low: 190, q: 1 }
};
const sizes = Object.entries(SIZES);
/** Lands are painted at half sharpness: the same picture, and a slow computer is done in time. */
const HALF = 0.5;
type Size = (typeof SIZES)['phone'];
/** How bright a color like #a1b2c3 is. */
const bright = (color: string) => {
	const [r, g, b] = [1, 3, 5].map((at) => {
		const part = parseInt(color.slice(at, at + 2), 16) / 255;
		return part <= 0.04045 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4;
	});
	return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
};
/** How well a dark color can be read on a light one. */
const contrast = (ink: string, sky: string) => (bright(sky) + 0.05) / (bright(ink) + 0.05);
const sheet = (width: number, height: number) => ({ width, height }) as ImageBitmap;
const ids = (sport: (typeof SPORTS)[number]) =>
	placesFor(sport).map(({ id }) => id as ClimbName | RaceName);
const numbers = (sport: string, size: Size) =>
	TIME.numbers({ ...size, sport, n: 7, least: 23, reach: 200 });
/** A falling line with one height for every step. */
const heights = ({ w, h, low }: Size, sport: string) => {
	const { top, bottom } = TIME.room({ sport, w, h, low });
	const count = Math.ceil(w / TIME.STEP) + 2;
	return Array.from({ length: count }, (_, i) => top + ((bottom - top) * i) / (count - 1));
};
const power = (sport: string, size: Size) =>
	TIME.power({ ...size, sport, heights: heights(size, sport) });

describe('the places of the Time machine', () => {
	it('all have a land, and there is no land without a place', () => {
		const known = SPORTS.flatMap(ids);
		const drawn = [...Object.keys(TIME.CLIMBS), ...Object.keys(TIME.RACES)];
		expect(new Set(known)).toEqual(new Set(drawn));
	});
	it('have words that can be read on their sky', () => {
		for (const sport of SPORTS) {
			for (const picture of PICTURES) {
				const { ink, sky } = TIME.look(picture, sport);
				expect(contrast(ink, sky), `${sport} ${picture}`).toBeGreaterThan(4.5);
			}
			for (const id of ids(sport)) {
				const { ink, sky } = TIME.look('course', sport, id);
				expect(contrast(ink, sky), id).toBeGreaterThan(4.5);
			}
		}
	});
});

describe.each(sizes)('on a %s picture', (name, size) => {
	it('keeps every row of the numbers in the picture, under the hill or the swimmer', () => {
		for (const sport of SPORTS) {
			const { first, row, top, then, now } = numbers(sport, size);
			expect(row).toBeGreaterThan(name === 'small' ? 18 : 22);
			expect(first + 7 * row).toBeLessThanOrEqual(size.h);
			expect(top).toBeGreaterThan(size.low);
			if (sport === 'swim') expect(first).toBeGreaterThan(top);
			// Today stands in front, larger than the other day.
			expect(now.k).toBeGreaterThan(then.k);
			expect(now.x).toBeGreaterThan(then.x);
		}
	});

	it('puts the faster one ahead, and keeps both names in the picture and apart', () => {
		for (const sport of SPORTS)
			for (const id of ids(sport))
				for (const share of [0.55, 0.8, 0.93, 0.99, 1])
					for (const wide of [118, 146, 178]) {
						const stage = TIME.course({ ...size, sport, name: id });
						const names = ['now', 'then'] as const;
						const people = names.map((who, i) => ({
							at: stage.place(who, i ? share : 1),
							size: [wide, 28] as const
						}));
						const [first, second] = people;
						if (share < 1 && stage.flag) expect(first!.at.x).toBeGreaterThan(second!.at.x);
						if (share < 1 && !stage.flag) expect(first!.at.y).toBeLessThan(second!.at.y);
						const [a, b] = TIME.labels(stage, people, size.w);
						const about = `${id} ${share} ${wide}`;
						for (const { left, top } of [a!, b!]) {
							expect(left, about).toBeGreaterThanOrEqual(8);
							expect(left + wide, about).toBeLessThanOrEqual(size.w - 8);
							expect(top, about).toBeGreaterThan(size.low);
							expect(top + 28, about).toBeLessThanOrEqual(size.h);
						}
						const apart = Math.abs(a!.left - b!.left) >= wide || Math.abs(a!.top - b!.top) >= 28;
						expect(apart, about).toBe(true);
					}
	});

	it('has a hill that is never too steep, with room for you at the top', () => {
		for (const sport of SPORTS) {
			const { top, bottom, foot, high } = TIME.room({ ...size, sport });
			expect(top - high).toBeGreaterThanOrEqual(size.low);
			expect(bottom).toBeGreaterThan(top);
			expect(bottom - top).toBeLessThanOrEqual(size.w * 0.55 + 0.01);
			expect(foot).toBeLessThan(size.h);
		}
		for (const climb of Object.keys(TIME.CLIMBS) as ClimbName[]) {
			const { high } = TIME.mountain({ name: climb, w: size.w, h: size.h, sky: size.low });
			expect(high).toBeLessThanOrEqual(size.w * 1.05 + 0.01);
		}
	});

	it.each(SPORTS)('paints every land of %s and everyone in it', (sport) => {
		const half = { ...size, q: HALF };
		const you = sheet(1520, 1272);
		fakeOffscreen();
		/** Paints a land, and answers with sheets of its size. */
		const layersOf = (scene: TimeScene) => {
			const layers = SCENE.time(scene);
			expect(layers.length).toBeGreaterThan(0);
			for (const { width, height } of layers) {
				expect(width).toBe(Math.round(size.w * HALF));
				expect(height).toBeGreaterThan(0);
			}
			return layers.map(({ width, height }) => sheet(width, height));
		};
		const { ctx, calls } = fakeCanvas();
		const rows = numbers(sport, half);
		TIME.paintNumbers(ctx, rows, { layers: layersOf(rows.scene), then: you, now: you });
		for (const id of ids(sport)) {
			const stage = TIME.course({ ...half, sport, name: id });
			const people = (['then', 'now'] as const).map((who) => ({
				at: stage.place(who, 1),
				picture: you,
				other: who === 'then'
			}));
			const layers = layersOf(stage.scene);
			TIME.paintCourse(ctx, stage, { layers, people });
			TIME.paintCourse(ctx, stage, { layers, people, phase: 1.4 });
		}
		const hill = power(sport, half);
		const layers = layersOf(hill.scene);
		TIME.paintPower(ctx, hill, { layers, picture: you, then: null, x: 200 });
		const lower = hill.scene.now.map((y) => y + 20);
		TIME.paintPower(ctx, hill, { layers, picture: you, then: lower, x: 200 });
		const wall = TIME.bottles({ ...half, sport });
		TIME.paintBottles(ctx, wall, {
			layers: layersOf(wall.scene),
			then: { high: 0.5, full: 0.4 },
			now: { high: 1, full: 0.6 }
		});
		const numbersIn = calls.flatMap(({ args }) => args).filter((arg) => typeof arg === 'number');
		expect(numbersIn.every(Number.isFinite)).toBe(true);
	});
});
