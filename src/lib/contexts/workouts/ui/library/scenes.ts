// SPDX-License-Identifier: Apache-2.0
// The four roads of the library page, in the flat style of the coach's posters.
// Ported from docs/prototypes/library/scenes.js to typed, pure functions returning Shape[].
import {
	circle,
	mix,
	n,
	path,
	pine,
	poplar,
	rect,
	row,
	type Paint,
	type Shape
} from '$lib/ui/poster/shapes';

/** A scene palette: token names, resolved to --poster-* variables. */
export interface ScenePalette {
	/** The color of the sky. */
	sky: Paint;
	/** The color of the words. */
	ink: Paint;
	/** The colors of the land, from far to near. */
	ground: [Paint, Paint, Paint];
	/** The color of the road. */
	road: Paint;
	/** The color of the line on the road; missing means no line. */
	dashes?: Paint;
	/** How wide the road is, in pixels. */
	roadWidth: number;
	/** How high the road climbs; 1 is the normal height. */
	reach: number;
	/** The color of the flag at the end; missing means no flag. */
	flag?: Paint;
	/** The color of its pole. */
	flagPole?: Paint;
}

/** The drawing box at one size. */
export interface SceneBox {
	/** Width in pixels. */
	w: number;
	/** Height in pixels. */
	h: number;
	/** Scale of the motifs. */
	u: number;
	/** The horizon, from the top. */
	far: number;
	/** Horizontal padding of the road. */
	pad: number;
	/** Foot of the road (y of share 0). */
	low: number;
	/** Pixels for one unit of road height. */
	rise: number;
	/** y of the foot of the scene (where the land meets the bottom controls). */
	foot: number;
	/** Top limit for the road; nothing goes above it. */
	top?: number;
	/** Thin mode for small drawings. */
	thin?: boolean;
	/** No room for the flag. */
	bare?: boolean;
	/** Words above the scene: a sun that would shine through them sinks below `y`. */
	words?: Readonly<{ y: number; right: number }>;
}

/** Where everything lies after placing the road. */
export interface PlacedScene {
	/** How far from the left a share of the road lies; 0 is the start and 1 the end. */
	x: (share: number) => number;
	/** How far from the top the road is there. */
	y: (share: number) => number;
	/** The outline of the land, and the darker part of it near the front. */
	land: [string, string];
	/** The outline of the road. */
	way: string;
}

/** The height of the road at each share of its length. */
type RoadFn = (t: number) => number;
/** Draws what lies behind the road. */
type BackFn = (box: SceneBox) => Shape[];
/** Draws what stands beside the road. */
type StandFn = (box: SceneBox, at: PlacedScene) => Shape[];
/** Draws what stands in front of the road. */
type FrontFn = (box: SceneBox, at: PlacedScene) => Shape[];

/** Everything that makes one landscape. */
interface SceneDef {
	/** Its colors. */
	palette: ScenePalette;
	/** The shape of its road. */
	road: RoadFn;
	/** What lies behind the road. */
	back: BackFn;
	/** What stands beside the road. */
	stand?: StandFn;
	/** What stands in front of the road. */
	front?: FrontFn;
}

/** One rolling line of hills across the whole width. */
function hill(
	box: SceneBox,
	y: number,
	amp: number,
	wave: number,
	off: number,
	fill: Paint
): Shape {
	return path(
		`M0 ${n(box.h)}${row(box.w / 12 + 2, (i) => {
			const x = i * 12;
			const swell =
				Math.sin(x / (wave * box.u) + off) + 0.35 * Math.sin(x / (wave * 0.47 * box.u) + off * 2);
			return `L${x} ${n(y - amp * box.u * (0.5 + 0.4 * swell))}`;
		}).join('')}V${n(box.h)}z`,
		fill
	);
}

/** A cloud shape. */
function cloud(x: number, y: number, u: number, fill: Paint): Shape {
	return path(
		`M${n(x)} ${n(y)}h${n(70 * u)}a${n(18 * u)} ${n(18 * u)} 0 0 0 0 ${n(-36 * u)} ${n(26 * u)} ${n(26 * u)} 0 0 0 ${n(-50 * u)} ${n(-6 * u)} ${n(22 * u)} ${n(22 * u)} 0 0 0 ${n(-20 * u)} ${n(42 * u)}z`,
		fill
	);
}

/** The sun, clear of any words above the scene. */
const sun = ({ words }: SceneBox, x: number, y: number, r: number, fill: Paint) =>
	circle(x, words && words.right > x - r ? Math.max(y, words.y + r) : y, r, fill);

/** A rock peak: lit side, shaded side and a snowcap. */
function peak(
	x: number,
	y: number,
	left: number,
	right: number,
	base: number,
	lit: Paint,
	shade: Paint,
	snow: Paint
): Shape[] {
	/** A point on the mountain, from shares of its width and height. */
	const at = (side: number, share: number) => `${n(x + side * share)} ${n(y + (base - y) * share)}`;
	return [
		path(`M${at(-left, 1)}L${at(0, 0)}L${at(right, 1)}z`, lit),
		path(
			`M${at(0, 0)}L${at(right, 1)}H${n(x - left * 0.12)}L${n(x + right * 0.1)} ${n(y + (base - y) * 0.6)}L${n(x - left * 0.06)} ${n(y + (base - y) * 0.34)}z`,
			shade
		),
		path(
			`M${at(0, 0)}L${at(-left, 0.24)}L${n(x - left * 0.1)} ${n(y + (base - y) * 0.18)}L${n(x - left * 0.02)} ${n(y + (base - y) * 0.3)}L${n(x + right * 0.08)} ${n(y + (base - y) * 0.19)}L${at(right, 0.27)}z`,
			snow
		)
	];
}

/** A flag at the end of the road. */
function flag(x: number, y: number, u: number, color: Paint, pole: Paint): Shape[] {
	return [
		{
			d: `M${n(x)} ${n(y)}v${n(-58 * u)}`,
			stroke: pole,
			width: 3.5 * u
		},
		path(
			`M${n(x)} ${n(y - 58 * u)}h${n(-26 * u)}l${n(7 * u)} ${n(8 * u)} ${n(-7 * u)} ${n(8 * u)}h${n(26 * u)}z`,
			color
		)
	];
}

/** The four scenes, named after the Feel of the page. */
export const SCENES: Record<string, SceneDef> = {
	// Easy: a flat road through fields.
	easy: {
		palette: {
			sky: 'century-sky',
			ink: 'century-ink',
			ground: ['century-ground-1', 'century-ground-2', 'century-ground-3'],
			road: 'century-road',
			dashes: 'paper',
			roadWidth: 13,
			reach: 0.3
		},
		road: () => 0.5,
		back: (box) => [
			sun(box, box.w * 0.83, box.far - 48 * box.u, 27 * box.u, 'century-sun'),
			cloud(box.w * 0.52, box.far - 40 * box.u, 0.62 * box.u, 'century-cloud'),
			...(box.far > 280
				? [cloud(box.w * 0.14, box.far - 12 * box.u, 0.8 * box.u, 'century-cloud')]
				: []),
			hill(box, box.low - 44 * box.u, 14, 150, 0.6, 'century-field-1'),
			hill(box, box.low - 33 * box.u, 10, 110, 3, 'century-field-2')
		],
		stand: (box, at) =>
			[0.56, 0.62, 0.68, 0.74, 0.8, 0.86, 0.92, 0.98].map((atShare, i) =>
				poplar(box.w * atShare, at.y(atShare) - 3, (42 + i * 6) * box.u, 'century-ground-3')
			)
	},
	// Medium: a single track through a forest.
	medium: {
		palette: {
			sky: 'trail-sky',
			ink: 'trail-ink',
			ground: ['trail-ground-1', 'trail-ground-2', 'trail-ground-3'],
			road: 'trail-road',
			roadWidth: 6,
			reach: 0.62
		},
		road: (t) => 0.42 + 0.2 * Math.sin(t * 13 + 0.6) + 0.1 * Math.sin(t * 27 + 1) + 0.16 * t,
		back: (box) => [
			...row(box.w / (24 * box.u) + 1, (i) =>
				pine(
					i * 24 * box.u,
					box.far + (22 + mix(i) * 12) * box.u,
					(44 + mix(i, 31) * 34 + (i * 24 * box.u > box.w * 0.52 ? 34 : 0)) * box.u,
					'trail-far-1'
				)
			),
			rect(0, box.far + 14 * box.u, box.w, box.h, 'trail-far-1'),
			...row(box.w / (34 * box.u) + 1, (i) =>
				pine(
					(i * 34 + 12) * box.u,
					box.far + (52 + mix(i, 29) * 14) * box.u,
					(54 + mix(i, 41) * 30 + ((i * 34 + 12) * box.u > box.w * 0.55 ? 38 : 0)) * box.u,
					'trail-wood-1'
				)
			),
			rect(0, box.far + 44 * box.u, box.w, box.h, 'trail-wood-1')
		],
		stand: (box, at) =>
			[0.03, 0.12, 0.2, 0.33, 0.41, 0.55, 0.61, 0.72, 0.79, 0.9, 0.97].map((atShare, i) =>
				pine(
					box.w * atShare,
					at.y(atShare) + 3,
					(46 + mix(i, 37) * 34 + (atShare > 0.5 ? 26 : 0)) * box.u,
					i % 2 ? 'trail-wood-2' : 'trail-ground-1'
				)
			),
		front: (box, at) =>
			[0.075, 0.27, 0.48, 0.665, 0.85].map((atShare, i) =>
				pine(
					box.w * atShare,
					at.y(atShare) + (30 + mix(i) * 10) * box.u,
					(50 + mix(i, 23) * 16) * box.u,
					'trail-ground-3'
				)
			)
	},
	// Hard: a steady climb.
	hard: {
		palette: {
			sky: 'fondo-sky',
			ink: 'fondo-ink',
			ground: ['fondo-ground-1', 'fondo-ground-2', 'fondo-ground-3'],
			road: 'fondo-road',
			roadWidth: 7,
			reach: 1,
			flag: 'fondo-flag',
			flagPole: 'fondo-ink'
		},
		road: (t) => 0.04 + 0.9 * (t * t * (3 - 2 * t) * 0.55 + t * 0.45) + 0.025 * Math.sin(t * 17),
		back: (box) => [
			sun(box, box.w * 0.74, box.far - 34 * box.u, 52 * box.u, 'fondo-sun'),
			hill(box, box.far + 30 * box.u, 66, 120, 4.6, 'fondo-hill-1'),
			hill(box, box.far + 62 * box.u, 46, 90, 1.2, 'fondo-hill-2')
		]
	},
	// All out: a wall between snowy peaks.
	'all-out': {
		palette: {
			sky: 'wall-sky',
			ink: 'wall-ink',
			ground: ['wall-ground-1', 'wall-ground-2', 'wall-ground-3'],
			road: 'wall-road',
			roadWidth: 7,
			reach: 1.75,
			flag: 'wall-flag',
			flagPole: 'wall-ink'
		},
		road: (t) => {
			const at: [number, number][] = [
				[0, 0.02],
				[0.2, 0.05],
				[0.36, 0.13],
				[0.46, 0.16],
				[0.58, 0.38],
				[0.65, 0.42],
				[0.77, 0.78],
				[0.82, 0.81],
				[0.91, 1],
				[1, 1]
			];
			const i = Math.max(
				1,
				at.findIndex(([x]) => x >= t)
			);
			const [[x0, y0], [x1, y1]] = [at[i - 1], at[i]];
			return y0 + ((y1 - y0) * (t - x0)) / (x1 - x0);
		},
		back: (box) => [
			...peak(
				box.w * 0.17,
				box.far + 14 * box.u,
				120 * box.u,
				120 * box.u,
				box.low + 20,
				'fitness-track-1',
				'fitness-track-2',
				'wall-snow-far'
			),
			...peak(
				box.w * 0.7,
				box.far - 92 * box.u,
				170 * box.u,
				170 * box.u,
				box.low + 20,
				'fitness-track-2',
				'fitness-ground-1',
				'paper'
			),
			...peak(
				box.w * 0.46,
				box.far - 18 * box.u,
				125 * box.u,
				125 * box.u,
				box.low + 20,
				'fitness-track-3',
				'wall-shade',
				'paper'
			)
		]
	}
};

/** The road is drawn in this many pieces. */
const POINTS = 120;

/** The road profile: 121 values in 0..1 (× reach) for one scene. */
export function profile(id: string): number[] {
	const scene = SCENES[id];
	if (!scene) return [];
	return Array.from({ length: POINTS + 1 }, (_, i) => scene.road(i / POINTS) * scene.palette.reach);
}

/** Rounds off the sharp corners of a road. */
function soften(list: number[], reach: number): number[] {
	return list.map((_, i) => {
		const part = list.slice(Math.max(0, i - reach), i + reach + 1);
		return part.reduce((sum, value) => sum + value, 0) / part.length;
	});
}

/** Place the road in the box: compute x/y functions and the land/way paths. */
export function place(heights: number[], box: SceneBox): PlacedScene {
	const { w, pad, low, rise, foot, top = -Infinity } = box;
	/** The place from left to right for a share of the road. */
	const x = (share: number) => pad + share * (w - pad * 2);
	// The highest road still ends below what stands at the top of the page.
	const scale = Math.min(rise, (low - top) / Math.max(...heights, 0.001));
	const ys = heights.map((value) => low - value * scale);
	/** The height of the road at a share of its length. */
	const y = (share: number) => {
		const at = Math.min(1, Math.max(0, share)) * POINTS;
		const i = Math.min(POINTS - 1, Math.floor(at));
		return ys[i] + (ys[i + 1] - ys[i]) * (at - i);
	};
	/** Writes points down as a line. */
	const line = (list: number[]) =>
		list.map((value, i) => `L${n(x(i / POINTS))} ${n(value)}`).join('');
	const middle = soften(ys, 6).map((value, i) =>
		Math.max(ys[i] + 12, value + (foot - value) * 0.5)
	);
	/** Writes points down as land, filled to the bottom. */
	const land = (list: number[], bottom: number) =>
		`M-9 ${n(bottom)}V${n(list[0])}${line(list)}L${n(w + 9)} ${n(list.at(-1)!)}V${n(bottom)}z`;
	return {
		x,
		y,
		land: [land(ys, foot + 400), land(middle, foot + 400)],
		way: `M-9 ${n(ys[0])}${line(ys)}L${n(w + 9)} ${n(ys.at(-1)!)}`
	};
}

/** The scenery behind the road; it does not change while the time does. */
export function back(id: string, box: SceneBox): Shape[] {
	const scene = SCENES[id];
	if (!scene) return [];
	return [rect(0, 0, box.w, box.h, scene.palette.sky), ...scene.back(box)];
}

/** The road under a share of the whole width: the road itself keeps a margin on both sides. */
const across = (box: SceneBox, at: PlacedScene): PlacedScene => ({
	...at,
	y: (share) => at.y((share * box.w - box.pad) / (box.w - box.pad * 2))
});

/** What stands on the road's land, behind it. */
export function stand(id: string, box: SceneBox, at: PlacedScene): Shape[] {
	const scene = SCENES[id];
	if (!scene.stand) return [];
	return scene.stand(box, across(box, at));
}

/** What stands in front of the road. */
export function front(id: string, box: SceneBox, at: PlacedScene): Shape[] {
	const scene = SCENES[id];
	if (!scene.front) return [];
	return scene.front(box, across(box, at));
}

/** The land and its road. */
export function land(id: string, box: SceneBox, at: PlacedScene): Shape[] {
	const scene = SCENES[id];
	if (!scene) return [];
	const { ground, road, dashes, roadWidth, flag: flagColor, flagPole } = scene.palette;
	const shapes: Shape[] = [
		path(at.land[0], ground[0]),
		path(at.land[1], ground[1]),
		rect(-9, box.foot, box.w + 18, box.h, ground[2])
	];
	if (flagColor && flagPole && !box.thin && !box.bare) {
		shapes.push(...flag(at.x(1) - 2, at.y(1), box.u, flagColor, flagPole));
	}
	const width = roadWidth * (box.thin ? 0.55 : 1);
	shapes.push({
		d: at.way,
		stroke: road,
		width
	});
	if (dashes) {
		shapes.push({
			d: at.way,
			stroke: dashes,
			width: width / 5,
			dash: `${width * 0.8} ${width}`
		});
	}
	return shapes;
}

/** The same place as a small picture, for a button. Returns shapes in a viewBox of w×h. */
export function small(id: string, w: number, h: number): Shape[] {
	const box: SceneBox = {
		w,
		h,
		u: 0.42,
		far: h * 0.42,
		pad: 0,
		low: h * 0.62,
		rise: h * (id === 'all-out' ? 0.34 : 0.4),
		foot: h * 0.62,
		thin: true
	};
	const at = place(profile(id), box);
	return [...back(id, box), ...stand(id, box, at), ...land(id, box, at)];
}

/** Where a tile's words end and its buttons begin, in px from its top. */
export interface WordsBox {
	/** The tile's width in pixels. */
	w: number;
	/** The tile's height in pixels. */
	h: number;
	/** The bottom of the words. */
	top: number;
	/** How far right the words reach. */
	right: number;
	/** The top of the buttons, or the tile's height without any. */
	foot: number;
	/** Whether the tile is wide, so the words stand beside the road. */
	wide: boolean;
}

/** The least rise that still leaves room for a flag beside the words. */
const FLAG_RISE = 40;

/**
 * The landscape behind a tile's words: hills and road lie between the words and the buttons.
 * `road` off is a day without a session: the same land with nothing to ride on it.
 */
export function behindWords(
	id: string,
	{ w, h, top, right, foot, wide }: WordsBox,
	road = true
): Shape[] {
	const low = h < 260;
	const ground = foot - (wide ? 30 : low ? 0 : 8);
	const sky = top + (low ? 6 : wide && w < 520 ? 44 : 14);
	const rise = Math.max(1, Math.min(ground - 12 - sky, w * 0.42));
	const fitted: SceneBox = {
		w,
		h,
		// Trees are as tall as their scale: in a low tile they are small ones.
		u: Math.min(1.7, Math.max(id === 'hard' ? 0.5 : 0.3, rise / 105)),
		// The forest's trees reach high above its horizon.
		far: sky + rise * (id === 'medium' ? 0.75 : 0.3),
		pad: wide ? 42 : 24,
		low: ground - 12,
		rise,
		foot: ground,
		top: sky,
		thin: rise < FLAG_RISE,
		words: { y: top + 2, right }
	};
	const at = place(profile(id), fitted);
	// The flag flies left of the road's end, 58 units up.
	const bare = right > at.x(1) - 26 * fitted.u - 8 && at.y(1) - 58 * fitted.u < top;
	const box = { ...fitted, bare };
	const shapes = [
		// A cloud would drift behind the words.
		...back(id, box).filter(({ fill }) => fill !== 'century-cloud'),
		...stand(id, box, at),
		...land(id, box, at),
		...front(id, box, at)
	];
	return road ? shapes : shapes.filter(({ stroke }) => !stroke);
}

/** The ink and ground colors of a scene, for styling the page around it. */
export function sceneColors(id: string): { sky: Paint; ink: Paint; ground3: Paint } {
	const scene = SCENES[id];
	if (!scene) return { sky: 'sky', ink: 'ink', ground3: 'ground-3' };
	return { sky: scene.palette.sky, ink: scene.palette.ink, ground3: scene.palette.ground[2] };
}
