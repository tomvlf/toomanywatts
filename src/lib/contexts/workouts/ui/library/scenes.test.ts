// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import {
	back,
	behindWords,
	front,
	land,
	place,
	profile,
	sceneColors,
	SCENES,
	small,
	stand,
	type SceneBox
} from './scenes';

const box: SceneBox = {
	w: 1200,
	h: 800,
	u: 1,
	far: 300,
	pad: 40,
	low: 600,
	rise: 200,
	foot: 640,
	top: 120
};
const feels = ['easy', 'medium', 'hard', 'all-out'];

describe.each(feels)('the %s road', (id) => {
	const heights = profile(id);
	const at = place(heights, box);

	it('stays between its foot and the top of the page', () => {
		expect(heights).toHaveLength(121);
		for (let share = 0; share <= 1; share += 0.05) {
			expect(at.y(share)).toBeLessThanOrEqual(box.low);
			expect(at.y(share)).toBeGreaterThanOrEqual(box.top! - 1e-6);
		}
		expect([at.x(0), at.x(1)]).toEqual([40, 1160]);
		expect([at.y(-1), at.y(2)]).toEqual([at.y(0), at.y(1)]);
	});

	it('draws every part with numbers only', () => {
		const shapes = [
			...back(id, box),
			...stand(id, box, at),
			...front(id, box, at),
			...land(id, box, at),
			...small(id, 160, 90)
		];
		expect(shapes.length).toBeGreaterThan(6);
		for (const { d } of shapes) expect(d).not.toMatch(/NaN|Infinity|undefined/);
	});

	it('gives the page the colors of its scene', () => {
		expect(sceneColors(id)).toEqual({
			sky: SCENES[id]!.palette.sky,
			ink: SCENES[id]!.palette.ink,
			ground3: SCENES[id]!.palette.ground[2]
		});
	});
});

it('climbs higher the harder it gets', () => {
	const climb = feels.map((id) => {
		const heights = profile(id);
		return heights.at(-1)! - heights[0]!;
	});
	expect(climb).toEqual([...climb].sort((a, b) => a - b));
});

it('flags the end of a climb, except on the small picture', () => {
	const flagged = (shapes: ReturnType<typeof land>) =>
		shapes.some(({ fill }) => fill === SCENES.hard!.palette.flag);
	expect(flagged(land('hard', box, place(profile('hard'), box)))).toBe(true);
	expect(flagged(small('hard', 160, 90))).toBe(false);
});

it('draws nothing for an unknown scene', () => {
	expect(profile('none')).toEqual([]);
	expect(back('none', box)).toEqual([]);
	expect(land('none', box, place(profile('easy'), box))).toEqual([]);
	expect(sceneColors('none')).toEqual({ sky: 'sky', ink: 'ink', ground3: 'ground-3' });
});

describe('a landscape behind words', () => {
	const tile = { w: 370, h: 300, top: 110, right: 250, foot: 230, wide: false };
	/** The highest point any land or road of these shapes reaches. */
	const highest = (shapes: ReturnType<typeof behindWords>) =>
		Math.min(
			...shapes
				.filter(({ stroke }) => stroke)
				.flatMap(({ d }) => [...d.matchAll(/[ML]-?[\d.]+ (-?[\d.]+)/g)].map((m) => Number(m[1])))
		);

	it.each(feels)('keeps the %s road below the words, on any tile', (id) => {
		for (const box of [
			tile,
			{ ...tile, h: 240, top: 150, foot: 190 },
			{ ...tile, w: 560, h: 420, foot: 340, wide: true }
		]) {
			const shapes = behindWords(id, box);
			expect(highest(shapes)).toBeGreaterThan(box.top);
			for (const { d } of shapes) expect(d).not.toMatch(/NaN|Infinity|undefined/);
		}
	});

	it('draws no cloud behind the words, and no road on a day without one', () => {
		expect(behindWords('easy', tile).some(({ fill }) => fill === 'century-cloud')).toBe(false);
		expect(behindWords('easy', tile, false).some(({ stroke }) => stroke)).toBe(false);
	});

	it('sinks the sun only when it would shine through the words', () => {
		const sunTop = (right: number) => {
			const { d } = behindWords('hard', { ...tile, right }).find(
				({ fill }) => fill === 'fondo-sun'
			)!;
			return Math.min(...[...d.matchAll(/-?[\d.]+/g)].map(Number).filter((_, i) => i === 1));
		};
		expect(sunTop(tile.w)).toBeGreaterThan(sunTop(40));
	});

	it('leaves the flag out when it would reach into the words', () => {
		const flagged = (box: typeof tile) =>
			behindWords('hard', box).some(({ fill }) => fill === 'fondo-flag');
		expect(flagged({ ...tile, top: 90 })).toBe(true);
		expect(flagged({ ...tile, top: 190 })).toBe(false);
		expect(flagged({ ...tile, top: 90, right: tile.w })).toBe(false);
	});
});
