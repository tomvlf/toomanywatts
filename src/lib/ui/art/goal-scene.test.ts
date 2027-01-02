// SPDX-License-Identifier: Apache-2.0
import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { fakeOffscreen } from './canvas.fixture';
import { GOALLANDS } from './goal-lands.js';
import { goalPose, goalSport, type GoalName } from './goal-names';
import { GOALSCENE } from './goal-scene.js';
import { GOALSEASON } from './goal-season.js';
import { GOALWATERS } from './goal-waters.js';
import { VIEW } from './scene-view.js';

afterEach(() => vi.unstubAllGlobals());

const GOALS = [...Object.keys(GOALLANDS), ...Object.keys(GOALWATERS)] as GoalName[];
/** The cards of a phone, of the later steps and of a wide page, with the height of the words. */
const CARDS = [
	[175, 140, 72],
	[97, 116, 46],
	[126, 320, 84]
] as const;
/** The small hill on Coach, and a goal that is opened on a phone and on a wide page. */
const PICTURES = [
	{ w: 350, h: 170, title: 0, high: 58, low: 170 },
	{ w: 358, h: 300, title: 124, high: 190, low: 274 },
	{ w: 1000, h: 330, title: 90, high: 150, low: 304 }
];
const picture = { width: 760, height: 848 } as ImageBitmap;

it('has a land or a water for every goal with colors', () => {
	const css = readFileSync('src/routes/base.css', 'utf8');
	const named = [...css.matchAll(/--poster-([a-z0-9]+)-sky:/g)].map(([, name]) => name);
	expect([...named].sort()).toEqual([...GOALS].sort());
	for (const goal of GOALS) {
		const water = GOALWATERS[goal as keyof typeof GOALWATERS];
		expect(goalSport(goal) === 'swim' || goalSport(goal) === 'row').toBe(!!water);
		if (water) expect(water.sport).toBe(goalSport(goal));
	}
	expect(goalPose('mountain')).toBe('climb');
	expect(goalPose('marathon')).toBe('run');
});

/** The contrast of white words on a color, as WCAG counts it. */
function onWhite(hex: string): number {
	const [r, g, b] = [1, 3, 5].map((at) => {
		const v = parseInt(hex.slice(at, at + 2), 16) / 255;
		return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
	});
	return 1.05 / (0.2126 * r! + 0.7152 * g! + 0.0722 * b! + 0.05);
}
it('ends every season in a color on which the white names are easy to read', () => {
	for (const [goal, { front }] of Object.entries(GOALLANDS))
		for (const color of front.ground.slice(1))
			expect(onWhite(color), goal).toBeGreaterThanOrEqual(4.5);
	for (const [goal, { water, deep }] of Object.entries(GOALWATERS))
		expect(onWhite(deep?.[2] ?? water[3]!), goal).toBeGreaterThanOrEqual(4.5);
});

describe.each(GOALS)('the goal %s', (goal) => {
	it('paints its card in every size, with and without the picture of you', () => {
		for (const [w, h, title] of CARDS)
			for (const you of [picture, null]) {
				fakeOffscreen();
				const card = GOALSCENE.card({ goal, pose: goalPose(goal), w, h, q: 1, title }, you);
				expect([card.width, card.height]).toEqual([w, h]);
			}
	});

	it('paints its season in two layers, before the start and halfway', () => {
		for (const { high, low, ...size } of PICTURES)
			for (const done of [null, 0.4]) {
				fakeOffscreen();
				const ys = Array.from({ length: 160 }, (_, i) => low - 50 - Math.sin(i / 20) ** 2 * 40);
				const scene = { goal, ...size, q: 0.5, ys, pad: 22, high, low, done, weeks: 14 };
				const layers = GOALSEASON.paint(scene);
				expect(layers).toHaveLength(2);
				for (const { width, height } of layers)
					expect([width, height]).toEqual([Math.round(size.w / 2), Math.round(size.h / 2)]);
			}
	});
});

it('puts you on the season with both wheels on the road, and never on a steep slope', () => {
	const you = { x: 100, k: 0.4, sport: 'ride' as const };
	expect(VIEW.onSeason(() => 50, you)).toMatchObject({ cx: 100, base: 50, slope: 0 });
	const climb = VIEW.onSeason((x) => 200 - x * 0.2, you);
	expect(climb.base).toBeCloseTo(180);
	expect(climb.slope).toBeCloseTo(0.2);
	expect(VIEW.onSeason((x) => x * 3, you).slope).toBe(-0.4);
	// The small card has smaller things on it, and a boat is long.
	expect(VIEW.seasonOf({ w: 350, h: 170 }).size).toBeLessThan(
		VIEW.seasonOf({ w: 350, h: 300 }).size
	);
	expect(VIEW.seasonOf({ w: 350, h: 300, sport: 'row' }).k).toBeLessThan(
		VIEW.seasonOf({ w: 350, h: 300 }).k
	);
});
