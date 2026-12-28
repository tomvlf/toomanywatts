// SPDX-License-Identifier: Apache-2.0
// The nine places of the Time machine as flat posters: a sky, layers of land, one landmark that
// makes the place recognisable, and a road to the flag. Ported from
// docs/prototypes/athlete/places.js to typed, pure functions returning Shape[].
import {
	circle,
	ellipse,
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
import { smooth, type Point, type Road } from './road';

/** The climbed mountain: middle, summit, foot and half its width. */
type Mount = Readonly<{ x: number; top: number; base: number; half: number }>;
/** The drawing box; `u` scales the motifs. */
type Box = Readonly<{ w: number; h: number; u: number; mount: Mount }>;
/** The picture's size with the road and its end. */
type Land = Box & Readonly<{ road: readonly Point[]; end: Point }>;
/** One tree: its place and its size. */
type Tree = Readonly<{ x: number; y: number; s: number }>;
/** Shapes in one place of the stack; `clip` keeps them inside an outline. */
export type Layer = Readonly<{ shapes: readonly Shape[]; clip?: string }>;

/** How one place is drawn. */
type World = Readonly<{
	/** Paints of the flag's pole and of everything the page lays over the picture. */
	pole: Paint;
	/** Middle, summit, foot and half width as shares of the picture. */
	mount?: readonly [number, number, number, number];
	/** Curved bends, or hairpins followed exactly. */
	curved: boolean;
	/** The bends of the road. */
	route: (box: Box) => Point[];
	/** The sky and what lies far away. */
	back: (box: Box) => Shape[];
	/** The land the road runs over. */
	land: (land: Land) => Layer[];
	/** The landmark by which people know the place. */
	mark?: (land: Land) => Shape[];
	/** What stands in front. */
	fore: (box: Box) => Shape[];
	/** An arch over the road instead of a flag. */
	gate?: boolean;
}>;

/** A finished poster, with the road the riders follow. */
export type Poster = Road &
	Readonly<{
		/** How much larger everything is on a wide screen. */
		u: number;
		/** Behind the road. */
		art: readonly Layer[];
		/** The flag at the end of the road. */
		flag: readonly Shape[];
		/** In front of the road. */
		fore: readonly Shape[];
	}>;

/** The name of the lightest color. */
const PAPER = 'paper';

/* ---- motifs ---- */
/** One rolling line of hills over the whole width. */
const hill = (v: Box, y: number, amp: number, wave: number, off: number, fill: Paint): Shape =>
	path(
		`M0 ${n(v.h)}${row(v.w / 10 + 2, (i) => {
			const a = (i * 10) / (wave * v.u) + off;
			const lift = 0.5 + 0.4 * (Math.sin(a) + 0.35 * Math.sin(a * 2.1 + off));
			return `L${i * 10} ${n(y - amp * v.u * lift)}`;
		}).join('')}V${n(v.h)}z`,
		fill
	);
/** One mountain top, with snow when a color for snow is given. */
function peak(x: number, y: number, half: number, base: number, fill: Paint, snow?: Paint) {
	const steep = (base - y) / half;
	const s = half * 0.27;
	const rock = path(`M${n(x - half)} ${n(base)}L${n(x)} ${n(y)}L${n(x + half)} ${n(base)}z`, fill);
	if (!snow) return [rock];
	const cap = `M${n(x)} ${n(y)}L${n(x - s)} ${n(y + s * steep)}l${n(s * 0.55)} ${n(-s * 0.3)} ${n(s * 0.4)} ${n(s * 0.5)} ${n(s * 0.45)} ${n(-s * 0.55)}L${n(x + s)} ${n(y + s * steep)}z`;
	return [rock, path(cap, snow)];
}
/** One cloud. */
const cloud = (x: number, y: number, u: number): Shape =>
	path(
		`M${n(x)} ${n(y)}h${n(70 * u)}a${n(18 * u)} ${n(18 * u)} 0 0 0 0 ${n(-36 * u)} ${n(26 * u)} ${n(26 * u)} 0 0 0 ${n(-50 * u)} ${n(-6 * u)} ${n(22 * u)} ${n(22 * u)} 0 0 0 ${n(-20 * u)} ${n(42 * u)}z`,
		PAPER
	);
/** One round tree. */
const round = (x: number, y: number, h: number, fill: Paint, trunk: Paint): Shape[] => [
	rect(x - h * 0.04, y - h * 0.4, h * 0.08, h * 0.4, trunk),
	circle(x, y - h * 0.64, h * 0.34, fill)
];
/** One house. */
function house(x: number, y: number, s: number, wall: Paint, roof: Paint, light: Paint): Shape[] {
	const gable = `M${n(x - s * 0.6)} ${n(y - s * 0.68)}L${n(x)} ${n(y - s * 1.2)}L${n(x + s * 0.6)} ${n(y - s * 0.68)}z`;
	return [
		rect(x - s / 2, y - s * 0.7, s, s * 0.7, wall),
		path(gable, roof),
		rect(x - s * 0.24, y - s * 0.48, s * 0.17, s * 0.22, light),
		rect(x + s * 0.08, y - s * 0.48, s * 0.17, s * 0.22, light)
	];
}
/** An open line; `shapes.ts` draws filled paths only. */
const line = (d: string, stroke: Paint, width: number): Shape => ({ d, stroke, width });

/* ---- the climbed mountain ---- */
/** `bow` above 1 is a dome, below 1 a sharp summit. Everything in `inside` stays on the mountain. */
function mountain(
	v: Box,
	bow: number,
	rough: number,
	face: Paint,
	shade: Paint,
	inside: readonly Shape[]
): Layer[] {
	const { x, top, base, half } = v.mount;
	/** One side of the mountain, from the top down. */
	const side = (sign: number) =>
		Array.from({ length: 41 }, (_, i) => {
			const d = i / 40;
			const bump = rough * v.u * Math.sin(i * 1.9 + sign) * Math.min(1, d * 6);
			return `${n(x + sign * d * half)} ${n(top + (base - top) * d ** bow + bump)}`;
		});
	const outline = `M${side(-1).reverse().join('L')}L${side(1).join('L')}z`;
	const [drop, ridge] = [base - top, half * 0.1];
	const dark = `M${n(x)} ${n(top - 9)}L${n(x + ridge)} ${n(top + drop * 0.2)}L${n(x - ridge * 0.4)} ${n(top + drop * 0.42)}L${n(x + ridge * 1.6)} ${n(top + drop * 0.7)}L${n(x + ridge)} ${n(base)}H${n(x + half)}V${n(top - 9)}z`;
	return [
		{ shapes: [path(outline, face)] },
		{ shapes: [...inside, path(dark, shade)], clip: outline }
	];
}
/**
 * Hairpins up the mountain's face: straights joined by half circles, narrower towards the top.
 * A low picture gets fewer, so the road never touches itself.
 */
const hairpins =
	(most: number, bow: number, reach = 0.66) =>
	(v: Box): Point[] => {
		const { x, top, base, half } = v.mount;
		const turns = v.h < 260 ? Math.ceil(most * 0.5) : most;
		const foot = Math.min(base, v.h * 0.95);
		const points: Point[] = [[-v.w * 0.04, foot]];
		const step = (foot - top) / (turns + 0.6);
		for (let i = 0; i < turns; i++) {
			const y = foot - step * (i + 0.62);
			const wide = half * ((y - top) / (base - top)) ** (1 / bow) * reach;
			const sign = i % 2 ? -1 : 1;
			const edge = Math.min(Math.max(x + sign * wide, v.w * 0.07), v.w * 0.93);
			const r = Math.min(step * 0.34, wide * 0.45);
			for (let k = 0; k <= 12; k++) {
				const a = (k / 12) * Math.PI;
				points.push([edge - sign * r + sign * r * Math.sin(a), y + r * Math.cos(a)]);
			}
		}
		return [...points, [x, top + 2 * v.u]];
	};
/** Bends given as shares of the picture. */
const bends =
	(list: readonly Point[]) =>
	(v: Box): Point[] =>
		list.map(([x, y]) => [x * v.w, y * v.h]);

/** Which trees to plant, and where. */
type Woods = Readonly<{
	/** How many. */
	count: number;
	/** Where they begin, from the top, as a part of the height. */
	from: number;
	/** Where they end, from the top, as a part of the height. */
	to: number;
	/** How large they are. */
	size: number;
	/** Another number gives other places. */
	seed?: number;
	/** Draws one tree. */
	make: (x: number, y: number, s: number) => Shape | readonly Shape[];
	/** Tells whether a tree may stand there. */
	keep?: (tree: Tree) => boolean;
}>;
/** Trees over the land, bigger towards you, never on the road and never past the edge. */
function woods(v: Land, { count, from, to, size, make, seed = 1, keep = () => true }: Woods) {
	/** True when a tree does not stand on the road. */
	const clear = (t: Tree) =>
		!v.road.some(
			([x, y]) =>
				Math.abs(x - t.x) < t.s * 0.38 + 9 * v.u && y > t.y - t.s - 6 * v.u && y < t.y + 9 * v.u
		);
	return Array.from({ length: Math.ceil(count * Math.max(1, v.w / 480)) }, (_, i): Tree => {
		const share = mix(i * 7 + seed, 41);
		return {
			x: v.w * mix(i + seed * 11, 37),
			y: v.h * (from + (to - from) * share),
			s: size * v.u * (0.65 + 0.6 * share)
		};
	})
		.sort((a, b) => a.y - b.y)
		.filter((tree) => keep(tree) && clear(tree))
		.flatMap((tree) => make(tree.x, tree.y, tree.s));
}
/** Tells whether a tree stands on the mountain. */
const onMountain =
	({ mount }: Box, bow: number, gap = 0.08) =>
	(t: Tree) => {
		const { x, top, base, half } = mount;
		return t.y - t.s > top + (base - top) * Math.min(1, Math.abs(t.x - x) / half + gap) ** bow;
	};
/** One of two or three kinds, by where a tree happens to stand. */
const odd = (x: number) => Math.round(x) % 2 === 1;

/* ---- the places ---- */
const WORLDS: Readonly<Record<string, World>> = {
	ventoux: {
		pole: 'ventoux-front',
		mount: [0.62, 0.3, 0.98, 0.98],
		curved: false,
		route: hairpins(5, 1.1),
		back: (v) => [
			circle(v.w * 0.3, v.h * 0.46, 44 * v.u, 'ventoux-sun'),
			hill(v, v.h * 0.6, 52, 110, 1.2, 'ventoux-hill-1'),
			hill(v, v.h * 0.7, 44, 80, 3.4, 'ventoux-hill-2')
		],
		land: (v) => {
			// Bare white stone above the trees: the Ventoux from far away.
			const edge = v.mount.top + (v.mount.base - v.mount.top) * 0.34;
			const trees = row(
				v.w / 16 + 2,
				(i) => `L${i * 16} ${n(edge + (i % 2 ? 11 : -7) * v.u * (0.5 + mix(i)))}`
			).join('');
			return [
				...mountain(v, 1.1, 0, 'ventoux-face', 'ventoux-shade', [
					rect(0, 0, v.w, edge, 'ventoux-stone'),
					path(`M0 ${n(edge - 9)}${trees}V${n(v.h)}H0z`, 'ventoux-face'),
					hill(v, v.h * 0.8, 34, 70, 2, 'ventoux-ground')
				]),
				{
					shapes: woods(v, {
						count: 46,
						from: 0.62,
						to: 0.9,
						size: 25,
						make: (x, y, s) => pine(x, y, s, 'ventoux-tree'),
						keep: onMountain(v, 1.1)
					})
				}
			];
		},
		mark: ({ end, u }) => {
			const [x, y] = [end[0] + 15 * u, end[1] + 5 * u];
			return [
				rect(x - 8 * u, y - 14 * u, 26 * u, 14 * u, PAPER),
				rect(x - 8 * u, y - 14 * u, 26 * u, 3 * u, 'ventoux-wall'),
				rect(x + 2 * u, y - 34 * u, 7 * u, 20 * u, PAPER),
				rect(x + 4 * u, y - 56 * u, 3 * u, 22 * u, 'ventoux-flag'),
				rect(x + 4 * u, y - 49 * u, 3 * u, 5 * u, PAPER),
				rect(x + 4 * u, y - 40 * u, 3 * u, 4 * u, PAPER)
			];
		},
		fore: (v) => {
			const wide = Math.max(1, v.w / 480);
			/** One of two lavender colours, in turn. */
			const lavender = (i: number) => `ventoux-lavender-${(i % 2) + 1}`;
			return [
				hill(v, v.h * 0.985, 34, 120, 0.4, 'ventoux-near'),
				...row(9 * wide, (i) =>
					circle(i * 46 * v.u + 10, v.h * 0.985 - 5 * v.u * Math.sin(i), 9 * v.u, lavender(i + 1))
				),
				...row(10 * wide, (i) => circle(i * 46 * v.u - 14, v.h + 1, 11 * v.u, lavender(i)))
			];
		}
	},
	alpe: {
		pole: PAPER,
		mount: [0.63, 0.31, 1, 0.92],
		curved: false,
		route: hairpins(8, 0.92, 0.6),
		back: (v) => [
			...row(v.w / (112 * v.u) + 1, (i) =>
				peak(
					(i * 112 + 20) * v.u,
					v.h * (0.34 + mix(i, 41) * 0.16),
					112 * v.u,
					v.h * 0.8,
					`alpe-far-${(i % 2) + 1}`,
					PAPER
				)
			),
			...row(v.w / (130 * v.u) + 1, (i) =>
				peak(
					(i * 130 - 24) * v.u,
					v.h * (0.52 + mix(i, 29) * 0.1),
					120 * v.u,
					v.h * 0.9,
					'alpe-mid'
				)
			)
		],
		land: (v) => [
			...mountain(v, 0.92, 3, 'alpe-face', 'alpe-shade', [
				hill(v, v.h * 0.74, 40, 60, 1, 'alpe-ground-1'),
				hill(v, v.h * 0.88, 30, 50, 4, 'alpe-ground-2')
			]),
			{
				shapes: woods(v, {
					count: 60,
					from: 0.52,
					to: 0.92,
					size: 25,
					make: (x, y, s) => pine(x, y, s, 'alpe-edge'),
					keep: onMountain(v, 0.92)
				})
			}
		],
		mark: ({ end, u }) =>
			[
				[-30, 11, 13],
				[18, 5, 15],
				[36, 17, 13]
			].flatMap(([x, y, s]) =>
				house(end[0] + x! * u, end[1] + y! * u, s! * u, 'alpe-wood', PAPER, 'alpe-road')
			),
		fore: (v) => [
			hill(v, v.h * 0.99, 34, 90, 2.4, 'alpe-near'),
			...row(v.w / (44 * v.u), (i) =>
				i * 44 * v.u < v.w * 0.3
					? []
					: [pine((i * 44 + 8) * v.u, v.h + 5, (36 + mix(i) * 22) * v.u, 'alpe-front')]
			)
		]
	},
	galibier: {
		pole: PAPER,
		mount: [0.6, 0.31, 1.02, 1.05],
		curved: false,
		route: hairpins(6, 0.85, 0.7),
		back: (v) => [
			circle(v.w * 0.24, v.h * 0.54, 40 * v.u, 'galibier-road'),
			...row(v.w / (150 * v.u) + 1, (i) =>
				peak(
					(i * 150 + 70) * v.u,
					v.h * (0.36 + mix(i, 41) * 0.16),
					140 * v.u,
					v.h * 0.86,
					`galibier-far-${(i % 2) + 1}`,
					'galibier-glow'
				)
			),
			...row(v.w / (120 * v.u) + 1, (i) =>
				peak(
					(i * 120 - 10) * v.u,
					v.h * (0.6 + mix(i, 29) * 0.1),
					120 * v.u,
					v.h * 0.95,
					'galibier-mid'
				)
			)
		],
		land: (v) => {
			const { x, top, base, half } = v.mount;
			const line = top + (base - top) * 0.26;
			const melt = row(
				v.w / 14 + 1,
				(i) => `L${n(v.w - i * 14)} ${n(line + (i % 2 ? 20 : -8) * v.u * (0.4 + mix(i, 31)))}`
			).join('');
			return mountain(v, 0.85, 4, 'galibier-face', 'galibier-shade', [
				path(`M0 0H${n(v.w)}V${n(line)}${melt}z`, 'galibier-snow'),
				...row(9, (i) =>
					path(
						`M${n(x + (mix(i, 23) - 0.5) * half)} ${n(line + (24 + i * 13) * v.u)}l${n(26 * v.u)} ${n(-5 * v.u)} ${n(18 * v.u)} ${n(9 * v.u)} ${n(-30 * v.u)} ${n(5 * v.u)}z`,
						'galibier-patch'
					)
				),
				hill(v, v.h * 0.86, 36, 80, 2, 'galibier-ground')
			]);
		},
		fore: (v) => [hill(v, v.h * 0.985, 40, 130, 5, 'galibier-edge')]
	},
	huy: {
		pole: 'huy-front',
		mount: [0.64, 0.32, 1, 0.86],
		curved: true,
		route: (v) => {
			const { x, top, half } = v.mount;
			/** A point on the mountain, from shares of its width and height. */
			const at = (a: number, b: number): Point => [x + a * half, top + b * (v.h * 0.95 - top)];
			return [
				[-v.w * 0.04, v.h * 0.955],
				at(-0.5, 0.9),
				at(-0.1, 0.76),
				at(0.16, 0.62),
				at(0.06, 0.5),
				at(-0.2, 0.44),
				at(-0.22, 0.34),
				at(-0.05, 0.24),
				at(0.04, 0.12),
				[x, top + 2 * v.u]
			];
		},
		back: (v) => [
			circle(v.w * 0.26, v.h * 0.5, 36 * v.u, 'huy-road'),
			hill(v, v.h * 0.62, 40, 90, 0.4, 'huy-hill-1'),
			hill(v, v.h * 0.72, 36, 70, 2.7, 'huy-hill-2')
		],
		land: (v) => [
			...mountain(v, 1.25, 0, 'huy-face', 'huy-shade', [
				hill(v, v.h * 0.76, 34, 60, 3, 'huy-ground-1'),
				hill(v, v.h * 0.9, 30, 50, 1, 'huy-ground-2')
			]),
			{
				shapes: woods(v, {
					count: 60,
					from: 0.5,
					to: 0.97,
					size: 32,
					seed: 3,
					make: (x, y, s) =>
						Math.round(x) % 5 < 2
							? round(x, y, s, odd(x) ? 'huy-tree-1' : 'huy-tree-2', 'huy-roof')
							: house(
									x,
									y,
									s * 0.66,
									odd(x) ? 'huy-brick' : 'huy-plaster',
									'huy-roof',
									'huy-light'
								),
					keep: onMountain(v, 1.25)
				})
			}
		],
		// The church of Our Lady of La Sarte, at the finish.
		mark: ({ end, u }) => {
			const [x, y] = [end[0] + 22 * u, end[1] + 9 * u];
			return [
				rect(x - 4 * u, y - 18 * u, 30 * u, 18 * u, 'huy-plaster'),
				path(
					`M${n(x + 8 * u)} ${n(y - 18 * u)}l${n(5 * u)} ${n(-9 * u)}h${n(14 * u)}v${n(9 * u)}z`,
					'huy-roof'
				),
				rect(x - 4 * u, y - 34 * u, 12 * u, 34 * u, 'huy-tower'),
				path(
					`M${n(x - 6 * u)} ${n(y - 34 * u)}l${n(8 * u)} ${n(-20 * u)} ${n(8 * u)} ${n(20 * u)}z`,
					'huy-roof'
				)
			];
		},
		fore: (v) => [hill(v, v.h * 0.985, 28, 100, 1.4, 'huy-near')]
	},
	flat: {
		pole: 'flat-front',
		curved: true,
		route: bends([
			[-0.04, 0.955],
			[0.4, 0.9],
			[0.82, 0.82],
			[0.8, 0.72],
			[0.42, 0.69],
			[0.2, 0.61],
			[0.42, 0.545],
			[0.72, 0.525],
			[0.8, 0.46]
		]),
		back: (v) => [
			circle(v.w * 0.62, v.h * 0.2, 26 * v.u, 'flat-sun'),
			cloud(v.w * 0.72, v.h * 0.33, 0.8 * v.u),
			cloud(v.w * 0.1, v.h * 0.4, 0.6 * v.u)
		],
		land: (v) => {
			const far = v.h * 0.46;
			// Tulips and grass in strips, wider towards you.
			const strips = [1, 2, 3, 4, 5, 2, 1, 4];
			/** The height of one strip of the fields; strips get wider closer by. */
			const top = (i: number) => far + (v.h - far) * (i / 8) ** 1.35;
			return [
				{
					shapes: [
						...row(v.w / (22 * v.u) + 1, (i) =>
							poplar(i * 22 * v.u, far + 3, (15 + mix(i) * 13) * v.u, 'flat-far')
						),
						...strips.map((field, i) => rect(0, top(i), v.w, v.h - top(i), `flat-field-${field}`)),
						...strips.map((_, i) => line(`M0 ${n(top(i))}H${n(v.w)}`, 'flat-ditch', 1.2)),
						...woods(v, {
							count: 13,
							from: 0.53,
							to: 0.9,
							size: 58,
							seed: 2,
							make: (x, y, s) => poplar(x, y, s, 'flat-near')
						})
					]
				}
			];
		},
		mark: ({ w, h, u }) => {
			const [x, y] = [w * 0.24, h * 0.49];
			const sails = [20, 110, 200, 290].flatMap((turn) => {
				const transform = `rotate(${turn} ${n(x)} ${n(y - 44 * u)})`;
				return [
					{ ...rect(x - u, y - 74 * u, 2 * u, 30 * u, 'flat-cap'), transform },
					{ ...rect(x + u, y - 73 * u, 7 * u, 23 * u, 'flat-sail'), transform }
				];
			});
			return [
				path(
					`M${n(x - 11 * u)} ${n(y)}l${n(4 * u)} ${n(-44 * u)}h${n(14 * u)}l${n(4 * u)} ${n(44 * u)}z`,
					'flat-mill'
				),
				path(
					`M${n(x - 9 * u)} ${n(y - 43 * u)}q${n(9 * u)} ${n(-15 * u)} ${n(18 * u)} 0z`,
					'flat-cap'
				),
				...sails
			];
		},
		fore: (v) => [hill(v, v.h * 0.995, 18, 120, 2, 'flat-near')]
	},
	five: {
		pole: 'five-front',
		curved: true,
		route: bends([
			[-0.04, 0.955],
			[0.38, 0.92],
			[0.84, 0.86],
			[0.88, 0.72],
			[0.56, 0.68],
			[0.18, 0.66],
			[0.14, 0.55],
			[0.44, 0.51],
			[0.72, 0.5],
			[0.8, 0.44]
		]),
		back: (v) => [
			circle(v.w * 0.64, v.h * 0.22, 26 * v.u, 'five-sun'),
			hill(v, v.h * 0.45, 40, 60, 1.4, 'five-far'),
			...row(v.w / (30 * v.u) + 1, (i) =>
				circle(i * 30 * v.u, v.h * 0.45, (13 + mix(i) * 9) * v.u, 'five-bush')
			)
		],
		land: (v) => {
			const pond = { x: v.w * 0.52, y: v.h * 0.79 };
			return [
				{
					shapes: [
						hill(v, v.h * 0.47, 22, 120, 0.4, 'five-ground-1'),
						hill(v, v.h * 0.64, 24, 90, 2.2, 'five-ground-2'),
						hill(v, v.h * 0.82, 24, 110, 4.2, 'five-ground-3'),
						ellipse(pond.x, pond.y, 76 * v.u, 17 * v.u, 'five-water'),
						ellipse(pond.x, v.h * 0.785, 52 * v.u, 6 * v.u, 'five-glint'),
						...woods(v, {
							count: 36,
							from: 0.51,
							to: 0.95,
							size: 46,
							seed: 4,
							make: (x, y, s) =>
								round(
									x,
									y,
									s,
									['five-tree-1', 'five-edge', 'five-tree-2'][Math.round(x) % 3]!,
									'five-trunk'
								),
							keep: (t) =>
								Math.abs(t.x - pond.x) > 100 * v.u ||
								t.y < pond.y - 22 * v.u ||
								t.y > pond.y + 60 * v.u
						})
					]
				}
			];
		},
		fore: (v) => [hill(v, v.h * 0.995, 18, 100, 1, 'five-near')]
	},
	ten: {
		pole: 'ten-front',
		curved: true,
		route: bends([
			[-0.04, 0.955],
			[0.4, 0.93],
			[0.86, 0.88],
			[0.86, 0.78],
			[0.5, 0.76],
			[0.16, 0.73],
			[0.16, 0.66],
			[0.46, 0.635],
			[0.72, 0.62],
			[0.82, 0.56]
		]),
		back: (v) => [
			circle(v.w * 0.6, v.h * 0.24, 28 * v.u, PAPER),
			...row(v.w / (44 * v.u) + 1, (i) => {
				const top = v.h * 0.46 - (14 + mix(i) * 58) * v.u;
				return rect((i * 44 - 8) * v.u, top, 38 * v.u, v.h - top, `ten-city-${(i % 2) + 1}`);
			}),
			rect(0, v.h * 0.46, v.w, v.h * 0.54, 'ten-water'),
			...row(16, (i) =>
				rect(v.w * mix(i, 37), v.h * (0.49 + mix(i, 29) * 0.09), 30 * v.u, 2.5 * v.u, 'ten-glint')
			)
		],
		land: (v) => [
			{
				shapes: [
					hill(v, v.h * 0.61, 14, 150, 0.6, 'ten-ground-1'),
					hill(v, v.h * 0.72, 18, 120, 2.4, 'ten-ground-2'),
					hill(v, v.h * 0.86, 18, 90, 1, 'ten-ground-3'),
					...woods(v, {
						count: 26,
						from: 0.66,
						to: 0.96,
						size: 44,
						seed: 5,
						make: (x, y, s) => round(x, y, s, odd(x) ? 'ten-near' : 'ten-tree', 'ten-front')
					})
				]
			}
		],
		// A suspension bridge over the river.
		mark: ({ w, h, u }) => {
			const y = h * 0.5;
			const gap = Math.max(150 * u, w * 0.42);
			const posts = [-0.2, 0.8, 1.8].map((i) => w * 0.16 + i * gap);
			return [
				...posts.slice(0, -1).flatMap((x) => [
					line(
						`M${n(x)} ${n(y - 46 * u)}Q${n(x + gap / 2)} ${n(y + 26 * u)} ${n(x + gap)} ${n(y - 46 * u)}`,
						'ten-cable',
						3 * u
					),
					...row(9, (k) => {
						const t = (k + 1) / 10;
						const low = y - 46 * u + 144 * u * t * (1 - t);
						return line(`M${n(x + gap * t)} ${n(y)}V${n(low)}`, 'ten-cable', 1.2 * u);
					})
				]),
				...posts.map((x) => rect(x - 4 * u, y - 52 * u, 8 * u, 72 * u, 'ten-bridge')),
				rect(0, y - 1, w, 6 * u, 'ten-bridge')
			];
		},
		fore: (v) => [hill(v, v.h * 0.995, 16, 100, 3, 'ten-near')]
	},
	halfway: {
		pole: 'halfway-front',
		curved: true,
		route: bends([
			[-0.04, 0.955],
			[0.36, 0.92],
			[0.8, 0.88],
			[0.9, 0.79],
			[0.6, 0.75],
			[0.2, 0.74],
			[0.12, 0.65],
			[0.36, 0.61],
			[0.62, 0.6],
			[0.78, 0.52],
			[0.8, 0.45]
		]),
		back: (v) => {
			const sea = v.h * 0.46;
			return [
				circle(v.w * 0.4, sea - 8 * v.u, 46 * v.u, 'halfway-sun'),
				rect(0, sea, v.w, v.h - sea, 'halfway-sea'),
				...row(8, (i) =>
					rect(
						v.w * 0.4 - (42 - i * 4) * v.u,
						sea + (5 + i * 9) * v.u,
						(84 - i * 8) * v.u,
						4 * v.u,
						'halfway-sun'
					)
				),
				path(
					`M${n(v.w * 0.08)} ${n(sea - 4 * v.u)}l${n(16 * v.u)} 0 ${n(-4 * v.u)} ${n(6 * v.u)}h${n(-9 * v.u)}zm${n(8 * v.u)} ${n(-2 * v.u)}v${n(-20 * v.u)}l${n(11 * v.u)} ${n(20 * v.u)}z`,
					PAPER
				)
			];
		},
		land: (v) => {
			const { w, h } = v;
			return [
				{
					shapes: [
						path(
							`M${n(w)} ${n(h * 0.44)}L${n(w * 0.7)} ${n(h * 0.455)}Q${n(w * 0.62)} ${n(h * 0.5)} ${n(w * 0.5)} ${n(h * 0.56)}T0 ${n(h * 0.62)}V${n(h)}H${n(w)}z`,
							'halfway-sand'
						),
						path(
							`M${n(w)} ${n(h * 0.44)}L${n(w * 0.72)} ${n(h * 0.45)}Q${n(w * 0.66)} ${n(h * 0.5)} ${n(w * 0.52)} ${n(h * 0.575)}T0 ${n(h * 0.645)}V${n(h)}H${n(w)}z`,
							'halfway-ground-1'
						),
						hill(v, h * 0.75, 22, 130, 0.4, 'halfway-ground-2'),
						hill(v, h * 0.88, 20, 100, 2.6, 'halfway-ground-3'),
						...woods(v, {
							count: 24,
							from: 0.66,
							to: 0.96,
							size: 40,
							seed: 6,
							make: (x, y, s) =>
								round(x, y, s * 0.8, `halfway-tree-${odd(x) ? 1 : 2}`, 'halfway-front')
						})
					]
				}
			];
		},
		mark: ({ w, h, u }) => {
			const [x, y] = [w * 0.91, h * 0.46];
			return [
				path(
					`M${n(x - 8 * u)} ${n(y)}l${n(3 * u)} ${n(-50 * u)}h${n(10 * u)}l${n(3 * u)} ${n(50 * u)}z`,
					PAPER
				),
				path(
					`M${n(x - 7 * u)} ${n(y - 14 * u)}h${n(14 * u)}l${n(-0.8 * u)} ${n(-12 * u)}h${n(-12.4 * u)}zM${n(x - 5.7 * u)} ${n(y - 38 * u)}h${n(11.4 * u)}l${n(-0.6 * u)} ${n(-10 * u)}h${n(-10.2 * u)}z`,
					'halfway-flag'
				),
				rect(x - 5 * u, y - 59 * u, 10 * u, 9 * u, 'halfway-sun'),
				path(
					`M${n(x - 7 * u)} ${n(y - 59 * u)}l${n(7 * u)} ${n(-8 * u)} ${n(7 * u)} ${n(8 * u)}z`,
					'halfway-front'
				)
			];
		},
		fore: (v) => [hill(v, v.h * 0.995, 18, 110, 5, 'halfway-near')]
	},
	city: {
		pole: 'city-front',
		curved: true,
		gate: true,
		route: bends([
			[-0.04, 0.955],
			[0.4, 0.93],
			[0.86, 0.88],
			[0.88, 0.79],
			[0.54, 0.765],
			[0.14, 0.745],
			[0.13, 0.665],
			[0.44, 0.635],
			[0.7, 0.62],
			[0.72, 0.54]
		]),
		back: (v) => {
			const y = v.h * 0.54;
			return [
				circle(v.w * 0.42, v.h * 0.4, 42 * v.u, 'city-road'),
				...row(v.w / (46 * v.u) + 1, (i) => {
					const top = y - (24 + mix(i, 71) * 74) * v.u;
					return rect((i * 46 - 10) * v.u, top, 40 * v.u, v.h - top, `city-far-${(i % 2) + 1}`);
				}),
				...row(v.w / (58 * v.u) + 1, (i) => {
					const top = y - (4 + mix(i, 47) * 58) * v.u;
					const lit = row(12, (k) =>
						mix(i * 9 + k, 61) > 0.45
							? [
									rect(
										(i * 58 - 15 + (k % 3) * 13) * v.u,
										top + (8 + Math.floor(k / 3) * 14) * v.u,
										6 * v.u,
										8 * v.u,
										'city-window'
									)
								]
							: []
					);
					const wall = i % 3 ? 'city-block' : 'city-edge';
					return [rect((i * 58 - 22) * v.u, top, 48 * v.u, v.h - top, wall), ...lit];
				})
			];
		},
		land: (v) => [
			{
				shapes: [
					hill(v, v.h * 0.585, 12, 160, 0.4, 'city-edge'),
					hill(v, v.h * 0.72, 14, 130, 2, 'city-ground-1'),
					hill(v, v.h * 0.86, 16, 110, 4, 'city-ground-2'),
					...woods(v, {
						count: 28,
						from: 0.64,
						to: 0.96,
						size: 40,
						seed: 7,
						make: (x, y, s) => round(x, y, s, odd(x) ? 'city-near' : 'city-tree', 'city-front')
					})
				]
			}
		],
		fore: (v) => [hill(v, v.h * 0.995, 16, 110, 2, 'city-near')]
	}
};

/** The flag or the arch at the end of the road. */
function finish(id: string, { gate, pole }: World, [x, y]: Point, u: number): Shape[] {
	const flag = `${id}-flag`;
	if (gate)
		return [
			rect(x - 25 * u, y - 36 * u, 5 * u, 40 * u, flag),
			rect(x + 20 * u, y - 36 * u, 5 * u, 40 * u, flag),
			rect(x - 25 * u, y - 42 * u, 50 * u, 14 * u, flag),
			...row(7, (i) =>
				rect(x + (i * 6.2 - 21.7) * u, y - (i % 2 ? 35 : 39.5) * u, 6.2 * u, 4.5 * u, PAPER)
			)
		];
	return [
		line(`M${n(x)} ${n(y)}v${n(-46 * u)}`, pole, 3 * u),
		path(
			`M${n(x)} ${n(y - 46 * u)}h${n(-30 * u)}l${n(8 * u)} ${n(9 * u)} ${n(-8 * u)} ${n(9 * u)}h${n(30 * u)}z`,
			flag
		)
	];
}

/** The places that have a poster. */
export const POSTERS = Object.keys(WORLDS);

/**
 * The mountain a place climbs at one size: middle, summit, foot and half its width, in pixels.
 * Null for a road without a mountain. The same box `poster` draws with.
 */
export function mountOf(id: string, w: number, h: number): Mount | null {
	const world = WORLDS[id];
	if (!world?.mount) return null;
	const [x, top, base, half] = world.mount;
	return {
		// In a low picture the flag stands beside the words instead of under them.
		x: w * (h < 230 ? Math.max(x, 0.72) : x),
		// Below the name of the place.
		top: Math.max(h * top, 66),
		base: h * base,
		half: Math.min(w * half, h * 1.15) * (w > 700 ? 1.05 : 0.95)
	};
}

/** The poster of a place at one size, with the road through it. */
export function poster(id: string, w: number, h: number): Poster {
	const world = WORLDS[id]!;
	const u = Math.min(1.7, Math.max(0.62, h / 390));
	const box: Box = { w, h, u, mount: mountOf(id, w, h) ?? { x: 0, top: 0, base: 0, half: 0 } };
	const points = smooth(world.route(box), world.curved);
	const end = points.at(-1)!;
	const land: Land = { ...box, road: points, end };
	return {
		u,
		points,
		// Wider towards you.
		wide: (y) => (4.5 + 7.5 * Math.max(0, (y - end[1]) / (h - end[1]))) * u,
		art: [{ shapes: world.back(box) }, ...world.land(land), { shapes: world.mark?.(land) ?? [] }],
		flag: finish(id, world, end, u),
		fore: world.fore(box)
	};
}
