// SPDX-License-Identifier: Apache-2.0
import { afterEach, describe, expect, it, vi } from 'vitest';
import { fakeCanvas, fakeOffscreen } from './canvas.fixture';
import { figureUrl } from './figure-files';
import { HOME, type HomeBox, type HomeKind, type HomeLook, type HomeSize } from './home.js';
import { SCENE } from './scene.js';
import { VIEW, type PlaceName } from './scene-view.js';
import { SIDES, type SidePose } from './sides.js';

afterEach(() => vi.unstubAllGlobals());

const STEPS = [
	[15, 0.6],
	[20, 0.92],
	[5, 0.5],
	[20, 0.92],
	[15, 0.5]
] as const;
const KINDS: readonly HomeKind[] = [
	...(['hard', 'medium', 'easy', 'long', 'run'] as const),
	...(['swim', 'swimmedium', 'swimhard', 'row', 'rowmedium', 'rowhard'] as const),
	...(['rest', 'goal', 'new'] as const)
];
/** A phone, a small phone with little room, and a wide page with the card beside the picture. */
const SIZES: Readonly<Record<string, HomeSize>> = {
	phone: { w: 390, h: 787, free: 390, foot: 515, words: 96, wide: false, q: 1 },
	low: { w: 360, h: 583, free: 360, foot: 330, words: 96, wide: false, q: 1 },
	laptop: { w: 1040, h: 720, free: 620, foot: 285, words: 136, wide: true, q: 1 },
	wide: { w: 1150, h: 850, free: 730, foot: 420, words: 150, wide: true, q: 1 }
};
/** Every state that a day can be in. */
const STATES: readonly Partial<HomeLook>[] = [
	{},
	{ written: true },
	{ done: true },
	{ held: true },
	{ absent: true }
];
const look = (kind: HomeKind, more: Partial<HomeLook> = {}): HomeLook => ({
	kind,
	steps: STEPS,
	...more
});
/** A picture that is only a size. */
const sheet = (width: number, height: number) => ({ width, height }) as ImageBitmap;
const layers = (high: number) => [high, high / 2, high / 4].map((h) => sheet(390, Math.round(h)));
/** Whether one box is inside the page. */
const inside = ([left, top, right, bottom]: HomeBox, w: number, h: number) =>
	left >= 0 && top >= 0 && right <= w && bottom <= h;

describe('the day on Home', () => {
	it.each([
		['hard', {}, 'climb'],
		['easy', {}, 'easy'],
		['long', {}, 'steady'],
		['hard', { done: true }, 'won'],
		['hard', { held: true }, 'wait'],
		['hard', { absent: true }, 'bike'],
		['run', {}, 'run'],
		['run', { done: true }, 'ran'],
		['run', { held: true }, 'stands'],
		['run', { absent: true }, null],
		['swimhard', { done: true }, 'swim'],
		['rowmedium', {}, 'row'],
		['rest', {}, 'rest'],
		['new', {}, 'bike'],
		['goal', {}, 'wait'],
		['goal', { sport: 'run' }, 'run'],
		['goal', { sport: 'swim' }, 'swim']
	] as const)('shows you on a %s day with %o as %s', (kind, more, figure) => {
		expect(HOME.stage(look(kind, more), SIZES.phone!).figure).toBe(figure);
	});

	it('has a picture of the man and the woman in every pose, also in motion', () => {
		for (const [name, { moves }] of Object.entries(SIDES.POSES))
			for (const who of ['man', 'woman']) {
				expect(figureUrl(`side-${name}-${who}`)).toBeTruthy();
				if (moves) expect(figureUrl(`side-${name}-moves-${who}`)).toBeTruthy();
			}
		for (const moving of Object.values(HOME.MOVING))
			expect(SIDES.POSES[moving as SidePose].moves).toBe(true);
	});

	it.each(Object.entries(SIZES))(
		'keeps the sign, the bubble and your head apart: %s',
		(_, size) => {
			for (const kind of KINDS)
				for (const more of STATES) {
					const stage = HOME.stage(look(kind, more), size);
					const { board, bubble, taken } = HOME.words(stage, {
						sign: [66, 62],
						says: [118, 44],
						reach: 190
					});
					const where = `${kind} ${JSON.stringify(more)}`;
					for (const box of taken.filter((_, i) => i !== (board ? 1 : 0)))
						expect(inside(box, size.free, stage.foot), where).toBe(true);
					if (board && bubble)
						expect(
							HOME.hit(
								[board.x, board.y, board.x + board.w, board.y + board.h],
								[bubble.x, bubble.y, bubble.x + 118, bubble.y + 44],
								0
							),
							where
						).toBe(false);
				}
		}
	);

	it.each(Object.entries(SIZES))('has room for the words on every top: %s', (_, size) => {
		for (const kind of [
			'hard',
			'medium',
			'long',
			'run',
			'swimhard',
			'rowhard',
			'rowmedium'
		] as const) {
			// Above the water the bubble needs that room when the picture is low.
			if (size === SIZES.low && /swim|row/.test(kind)) continue;
			const stage = HOME.stage(look(kind, { written: true }), size);
			const { tops, taken } = HOME.words(stage, { sign: [66, 62], says: [118, 44], reach: 190 });
			expect(tops).toHaveLength(2);
			for (const { x, y } of tops)
				for (const box of taken)
					expect(HOME.hit([x - 24, y - 24, x + 24, y], box), `${kind} ${x}`).toBe(false);
		}
	});

	it('gives the tops of the hard parts only when there are words for them', () => {
		const tops = (more: Partial<HomeLook>) =>
			HOME.words(HOME.stage(look('hard', more), SIZES.phone!), { sign: null, says: null, reach: 0 })
				.tops;
		expect(tops({ written: true })).toHaveLength(2);
		expect(tops({})).toHaveLength(0);
		expect(tops({ written: true, done: true })).toHaveLength(0);
	});

	it('copies the land from far to near, with you before the last layer', () => {
		const { ctx, calls } = fakeCanvas();
		const now = HOME.stage(look('hard'), SIZES.phone!);
		const [far, near, front] = layers(now.scene.high);
		const you = sheet(760, 848);
		HOME.still(ctx, now, { layers: [far!, near!, front!], picture: you });
		const pictures = calls.filter(({ name }) => name === 'drawImage').map(({ args }) => args);
		expect(pictures.map(([picture]) => picture)).toEqual([far, near, you, front]);
		// Each layer ends at the foot of the land.
		for (const at of [0, 1, 3])
			expect((pictures[at]![2] as number) + (pictures[at]![4] as number)).toBe(now.scene.high);
	});

	it('paints every day, standing still and on the way to every other one', () => {
		const { ctx } = fakeCanvas();
		const days = KINDS.flatMap((kind, i) => {
			const now = HOME.stage(look(kind, STATES[i % 5]), SIZES.phone!);
			const moving = now.figure && (HOME.MOVING[now.figure] ?? now.figure);
			return {
				now,
				layers: layers(now.scene.high),
				picture: now.figure ? sheet(760, 848) : null,
				moves: moving && SIDES.POSES[moving].moves ? sheet(1520, 1272) : null
			};
		});
		const board = { x: 300, y: 200, w: 66, h: 62 };
		for (const from of days) {
			HOME.still(ctx, from.now, { ...from, board });
			for (const to of days)
				for (const t of [0, 0.3, 0.5, 1])
					HOME.between(ctx, from, to, { t, phase: t * 2, hedge: sheet(300, 190) });
		}
	});
});

describe('the land of a workout', () => {
	it('has one mountain for each part that is not easy, higher when it is harder', () => {
		const peaks = VIEW.peaksOf(STEPS);
		expect(peaks.map(({ hard }) => hard)).toEqual([false, true, true]);
		expect(peaks[1]!.h).toBeGreaterThan(peaks[0]!.h);
		expect(peaks[1]!.x).toBeLessThan(peaks[2]!.x);
		expect(VIEW.peaksOf([])).toEqual([]);
	});

	it.each(
		Object.entries(SIZES).flatMap(([name, size]) =>
			KINDS.map((kind, i) => ({ name, size, kind, i }))
		)
	)('paints a day of $kind in three layers: $name', ({ size, kind, i }) => {
		fakeOffscreen();
		// Each kind has another state, so all are seen without painting everything five times.
		// Half sharpness: the same picture, and a slow computer is done in time.
		const { scene } = HOME.stage(look(kind, STATES[i % 5]), { ...size, q: 0.5 });
		const made = SCENE.day(scene, sheet(760, 848));
		expect(made).toHaveLength(3);
		for (const layer of made) expect(layer.height).toBeLessThanOrEqual(Math.round(scene.high / 2));
	});

	it('closes the road on land and on the water, and puts flags on the tops', () => {
		const painted = (kind: HomeKind, more: Partial<HomeLook>) => {
			const { calls } = fakeOffscreen();
			SCENE.day(HOME.stage(look(kind, more), SIZES.phone!).scene, null);
			return calls.length;
		};
		for (const kind of ['hard', 'rowhard', 'easy'] as const) {
			expect(painted(kind, { held: true })).toBeGreaterThan(painted(kind, {}));
			expect(painted(kind, { done: true })).toBeGreaterThan(painted(kind, {}));
		}
	});

	it('paints every place as a small picture, and the bushes between two days', () => {
		fakeOffscreen();
		for (const place of Object.keys(VIEW.LOOKS) as PlaceName[]) {
			const mini = SCENE.mini({ place, peaks: VIEW.peaksOf(STEPS), w: 37, h: 46, q: 2 });
			expect([mini.width, mini.height]).toEqual([74, 92]);
		}
		expect(SCENE.hedge({ k: 1.5, q: 2, floor: '#125539' }).width).toBeGreaterThan(300);
	});
});
