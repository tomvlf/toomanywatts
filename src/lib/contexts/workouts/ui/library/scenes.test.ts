// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import {
	back,
	front,
	land,
	place,
	profile,
	type SceneBox,
	sceneColors,
	SCENES,
	small,
	stand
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
