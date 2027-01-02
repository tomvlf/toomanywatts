// SPDX-License-Identifier: Apache-2.0
import { afterEach, describe, expect, it, vi } from 'vitest';
import { fakeCanvas, fillPress } from '$lib/ui/art/canvas.fixture';
import { LANDROAD } from '$lib/ui/art/coach-land.js';
import { WATERROAD } from '$lib/ui/art/coach-water.js';
import { GOALS } from '$lib/ui/art/goals.js';
import { MOVING } from '$lib/ui/art/moving.js';
import { PAINT } from '$lib/ui/art/paint.js';
import { WATERGOALS } from '$lib/ui/art/water-goals.js';
import { goalPlace, measureRoad, spot, type RoadSeason } from './road';
import { onTheRoad } from './road-picture';

afterEach(() => vi.unstubAllGlobals());

const season: RoadSeason = {
	minutes: [235, 255, 265, 195, 295, 320, 345, 235, 370, 395, 410, 290, 430, 455, 460, 325, 135],
	current: 6,
	now: 7.4,
	started: true
};
/** The land of a goal on a canvas without a screen, ready to move. */
function landOf(goalId: string, own: RoadSeason = season, wide = false) {
	const { ctx, calls } = fakeCanvas();
	const press = PAINT.press();
	const size = wide ? measureRoad(1000, 790, 0, 90, true) : measureRoad(390, 735, 105, 90, false);
	const water = goalId in WATERGOALS;
	const figure = !water
		? 'cyclist'
		: WATERGOALS[goalId as 'open3'].sport === 'swim'
			? 'swimmer'
			: 'rower';
	const places: string[] = [];
	const made = (water ? WATERROAD : LANDROAD).scene(ctx, press, {
		goalId,
		size,
		dpr: 2,
		spot: (place, at) => spot(size, place, at),
		goal: goalPlace(own),
		weeks: own.minutes,
		current: own.current,
		now: own.now,
		started: own.started,
		wide,
		figure,
		you: (brush, phase, scale) => {
			places.push(phase.toFixed(3));
			const [, , w, h] = MOVING.FIGURES[figure].box;
			MOVING.frame(brush, figure, [{ width: w * 8, height: h * 4 } as ImageBitmap], phase, scale);
		}
	});
	fillPress(press);
	/** Everything that is painted for one place. */
	const at = (place: number) => {
		calls.length = 0;
		made.draw(place);
		return calls.map(({ name, args }) => `${name} ${args.join(' ')}`);
	};
	return { ...made, at, jobs: press.jobs, you: places };
}
const ALL = [...Object.keys(GOALS), ...Object.keys(WATERGOALS)];

describe('who is on the road', () => {
	it('is the sport of the goal, or of the plan when the goal can be both', () => {
		expect(onTheRoad('gran-fondo', 'ride')).toBe('cyclist');
		expect(onTheRoad('fitness', 'run')).toBe('runner');
		expect(onTheRoad('open-water-3', 'ride')).toBe('swimmer');
		expect(onTheRoad('head-race', 'swim')).toBe('rower');
	});
});

describe('the picture of the road', () => {
	it.each(ALL)('%s: paints every place from the start to the finish', (goalId) => {
		for (const wide of [false, true]) {
			const land = landOf(goalId, season, wide);
			for (const { text } of land.jobs) expect(text).not.toMatch(/NaN|undefined|Infinity/);
			for (const place of [1, 4.5, season.now, 12.3, 17.2, goalPlace(season)]) {
				expect(land.at(place).length).toBeGreaterThan(20);
				expect(Number.isFinite(land.spot(place, place).x)).toBe(true);
			}
			expect(land.you.length).toBeGreaterThanOrEqual(6);
		}
	});

	it.each(['fondo', 'trail', 'swim1500', 'open5', 'head'])(
		'%s: looks the same at a place, however you came there',
		(goalId) => {
			const [there, around] = [landOf(goalId), landOf(goalId)];
			around.at(18);
			around.at(1);
			expect(around.at(9)).toEqual(there.at(9));
		}
	);

	it('moves you when the road moves', () => {
		const land = landOf('fondo');
		land.at(7.4);
		land.at(7.6);
		expect(new Set(land.you).size).toBe(2);
	});

	it.each<[string, RoadSeason, number]>([
		['before the start', { minutes: [100, 200], current: null, now: 1, started: false }, 1],
		['at the end', { minutes: [100, 200], current: null, now: 3, started: true }, 3],
		['with one week', { minutes: [100], current: 0, now: 1, started: true }, 1],
		['with empty weeks', { minutes: [0, 0, 0], current: 1, now: 2, started: true }, 2],
		[
			'with 60 weeks',
			{ minutes: Array<number>(60).fill(300), current: 30, now: 31, started: true },
			31
		]
	])('works %s', (_, own, at) => {
		for (const goalId of ['holiday', 'marathon', 'swim1500', 'open3', 'row2000'])
			expect(landOf(goalId, own).at(at).length).toBeGreaterThan(20);
	});
});
