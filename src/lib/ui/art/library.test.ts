// SPDX-License-Identifier: Apache-2.0
import { afterEach, describe, expect, it, vi } from 'vitest';
import { fakeCanvas, fakeOffscreen } from './canvas.fixture';
import { LIBRARY, type LibraryEffort } from './library.js';
import { SCENE } from './scene.js';
import { SIDES } from './sides.js';

afterEach(() => vi.unstubAllGlobals());

const SPORTS = ['ride', 'run', 'swim', 'row'] as const;
const EFFORTS: readonly LibraryEffort[] = ['easy', 'medium', 'hard', 'all-out'];
const STONES = [0.25, 0.625, 1];
/** A phone, a low phone and a wide page. */
const SIZES = {
	phone: { w: 390, h: 420, words: 150, q: 1, stones: STONES },
	low: { w: 360, h: 290, words: 120, q: 1, stones: STONES },
	wide: { w: 1260, h: 610, words: 190, q: 1, stones: STONES }
};
const sheet = (width: number, height: number) => ({ width, height }) as ImageBitmap;

describe('the land of the Library', () => {
	it('has another place for every effort on land', () => {
		for (const sport of ['ride', 'run'])
			expect(new Set(EFFORTS.map((effort) => LIBRARY.place(sport, effort))).size).toBe(4);
		// A sport without its own land gets that of the bike.
		expect(LIBRARY.place('hike', 'hard')).toBe(LIBRARY.place('ride', 'hard'));
	});

	it.each(Object.entries(SIZES))(
		'keeps you on the page from the first to the last minute: %s',
		(_, size) => {
			for (const sport of SPORTS)
				for (const effort of EFFORTS) {
					const stage = LIBRARY.stage(sport, effort, size);
					const [first, last] = [LIBRARY.xOf(stage, 0), LIBRARY.xOf(stage, 1)];
					expect(first).toBeGreaterThanOrEqual(56);
					expect(size.w - last).toBe(first);
					expect(stage.scene.stones[2]).toBe(last);
					// The road ends above the bars at both ends.
					expect(stage.view.base).toBeLessThan(size.h);
				}
		}
	);

	it.each(Object.entries(SIZES))('keeps your head below the words: %s', (_, size) => {
		for (const sport of ['ride', 'run'])
			for (const effort of EFFORTS) {
				const { view, figure } = LIBRARY.stage(sport, effort, size);
				const top = view.base - (SIDES.POSES[figure].head[1] + 15) * view.k;
				expect(top, `${sport} ${effort}`).toBeGreaterThan(size.words - 14);
			}
	});

	it.each(
		Object.entries(SIZES).flatMap(([name, size]) => SPORTS.map((sport) => ({ name, size, sport })))
	)('paints every effort of $sport, still and sliding: $name', ({ size, sport }) => {
		for (const effort of EFFORTS) {
			fakeOffscreen();
			// Half sharpness: the same picture, and a slow computer is done in time.
			const stage = LIBRARY.stage(sport, effort, { ...size, q: 0.5 });
			const [back, front] = SCENE.slide(stage.scene);
			expect([back!.width, back!.height]).toEqual([size.w / 2, size.h / 2 + 12]);
			expect(front!.height).toBeLessThan(back!.height);
			const { ctx, calls } = fakeCanvas();
			const layers = [sheet(size.w / 2, size.h / 2 + 12), sheet(size.w / 2, 45)];
			const more = {
				layers,
				picture: sheet(1520, 1272),
				labels: ['1 h', '2 h', '3 h'],
				x: 200
			};
			LIBRARY.paint(ctx, stage, more);
			LIBRARY.paint(ctx, stage, { ...more, phase: 3.4 });
			expect(calls.filter(({ name }) => name === 'fillText').map(({ args }) => args[0])).toEqual([
				'1 h',
				'2 h',
				'3 h',
				'1 h',
				'2 h',
				'3 h'
			]);
		}
	});

	it('colors the water of an all-out effort, which shares its place with a hard one', () => {
		const painted = (effort: LibraryEffort) => {
			const { calls } = fakeOffscreen();
			SCENE.slide({
				...LIBRARY.stage('row', effort, SIZES.phone).scene,
				view: LIBRARY.stage('row', 'hard', SIZES.phone).view
			});
			return calls.filter(({ args }) => args[0] === 'source-atop').length;
		};
		expect(painted('all-out')).toBeGreaterThan(painted('hard'));
	});
});
