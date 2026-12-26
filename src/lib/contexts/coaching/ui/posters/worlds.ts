// SPDX-License-Identifier: Apache-2.0
/**
 * @file The landscape behind the season for each goal, such as mountains, sea or a city.
 */

import type { PosterId } from './poster';
import {
	bar,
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

/** The poster landscape at one size, before the season is drawn in front of it. */
export type View = Readonly<{
	/** The width, in pixels. */
	w: number;
	/** The height, in pixels. */
	h: number;
	/** Scale of the motifs. */
	u: number;
	/** The horizon, from the top. */
	far: number;
}>;

/** The season in that landscape, for what stands on it. Both take a share 0..1 of the width. */
export type Ground = Readonly<{
	/** How high the ground is at that place, from the top. */
	y: (share: number) => number;
	/** False behind the hours label, where nothing should stand. */
	free: (share: number) => boolean;
}>;

/** One landscape. */
export type World = Readonly<{
	/** What marks the goal at the end of the season's road. */
	finish: 'flag' | 'gate';
	/** The color of the flag. */
	flag: Paint;
	/** The color of its pole. */
	pole: Paint;
	/** The color of the road. */
	road: Paint;
	/** The road's center line, for a paved road. */
	dashes?: Paint;
	/** Lines between the ground's layers, as on a running track. */
	lanes?: Paint;
	/** Draws everything behind the hill. */
	back: (view: View) => readonly Shape[];
	/** Draws what stands on the hill. */
	stand?: (view: View, ground: Ground) => readonly Shape[];
}>;

/** One rolling line of hills across the whole width. */
const hill = (v: View, y: number, amp: number, wave: number, off: number, fill: Paint): Shape =>
	path(
		`M0 ${n(v.h)}${row(v.w / 12 + 2, (i) => {
			const x = i * 12;
			const swell =
				Math.sin(x / (wave * v.u) + off) + 0.35 * Math.sin(x / (wave * 0.47 * v.u) + off * 2);
			return `L${x} ${n(y - amp * v.u * (0.5 + 0.4 * swell))}`;
		}).join('')}V${n(v.h)}z`,
		fill
	);

/** A summit, with a snowcap that follows its two slopes. */
const summit = (
	x: number,
	y: number,
	half: number,
	base: number,
	fill: Paint,
	snow?: Paint
): Shape[] => {
	const k = (base - y) / half;
	const s = Math.min(half * 0.3, 34);
	return [
		path(`M${n(x - half)} ${n(base)}L${n(x)} ${n(y)}L${n(x + half)} ${n(base)}z`, fill),
		...(snow
			? [
					path(
						`M${n(x)} ${n(y)}L${n(x - s)} ${n(y + s * k)}l${n(s * 0.55)} ${n(-s * 0.3)} ${n(s * 0.4)} ${n(s * 0.5)} ${n(s * 0.45)} ${n(-s * 0.55)}L${n(x + s)} ${n(y + s * k)}z`,
						snow
					)
				]
			: [])
	];
};

/** One cloud. */
const cloud = (x: number, y: number, u: number, fill: Paint): Shape =>
	path(
		`M${n(x)} ${n(y)}h${n(70 * u)}a${n(18 * u)} ${n(18 * u)} 0 0 0 0 ${n(-36 * u)} ${n(26 * u)} ${n(26 * u)} 0 0 0 ${n(-50 * u)} ${n(-6 * u)} ${n(22 * u)} ${n(22 * u)} 0 0 0 ${n(-20 * u)} ${n(42 * u)}z`,
		fill
	);

/** One parasol on the beach. */
const parasol = (x: number, y: number, u: number, fill: Paint): Shape[] =>
	[
		rect(-2, -58, 4, 62, 'holiday-ground-3'),
		path('M-34 -54a34 30 0 0 1 68 0z', fill),
		path('M-12 -54a12 30 0 0 1 24 0z', 'paper')
	].map((shape) => ({
		...shape,
		transform: `translate(${n(x)} ${n(y)}) rotate(-10) scale(${n(u)})`
	}));

/** The landscape of each goal. */
export const WORLDS: Readonly<Record<PosterId, World>> = {
	'gpx-route': {
		finish: 'flag',
		flag: 'route-flag',
		pole: 'route-ground-3',
		road: 'route-road',
		back: (v) => [
			...row(v.w / (130 * v.u) + 1, (i) =>
				summit(
					(i * 130 + 40) * v.u,
					v.far - (16 + mix(i, 37) * 62) * v.u,
					(110 + mix(i) * 36) * v.u,
					v.far + 120 * v.u,
					'route-far'
				)
			),
			hill(v, v.far + 78 * v.u, 46, 100, 2.4, 'route-rest')
		]
	},
	'gran-fondo': {
		finish: 'flag',
		flag: 'fondo-flag',
		pole: 'fondo-ground-3',
		road: 'fondo-road',
		back: (v) => [
			circle(v.w * 0.72, v.far - 62 * v.u, 60 * v.u, 'fondo-sun'),
			hill(v, v.far + 26 * v.u, 74, 120, 4.3, 'fondo-hill-1'),
			hill(v, v.far + 74 * v.u, 60, 90, 1.2, 'fondo-hill-2')
		]
	},
	century: {
		finish: 'flag',
		flag: 'century-flag',
		pole: 'century-ink',
		road: 'century-road',
		dashes: 'paper',
		back: (v) => [
			circle(v.w * 0.24, v.far - 62 * v.u, 30 * v.u, 'century-sun'),
			...row(v.w / 420, (i) =>
				cloud(v.w * 0.56 + i * 330 * v.u, v.far - (50 + mix(i) * 40) * v.u, v.u, 'century-cloud')
			),
			hill(v, v.far + 34 * v.u, 40, 110, 0.6, 'century-field-1'),
			hill(v, v.far + 62 * v.u, 34, 80, 3, 'century-field-2')
		],
		stand: (v, ground) =>
			(
				[
					[0.05, 78],
					[0.095, 66],
					[0.14, 54],
					[0.185, 42],
					[0.4, 74],
					[0.445, 62],
					[0.49, 50],
					[0.72, 78],
					[0.765, 64]
				] as const
			)
				.filter(([at]) => ground.free(at))
				.map(([at, size]) => poplar(v.w * at, ground.y(at) + 4, size * v.u, 'century-ground-3'))
	},
	'holiday-rides': {
		finish: 'flag',
		flag: 'holiday-parasol',
		pole: 'holiday-ground-3',
		road: 'paper',
		back: (v) => {
			const x = v.w * 0.56;
			const sea = v.far - 30 * v.u;
			return [
				circle(x, sea - 14 * v.u, 66 * v.u, 'holiday-sun'),
				path(
					`M0 ${n(sea)}l${n(40 * v.u)} ${n(-26 * v.u)} ${n(34 * v.u)} ${n(14 * v.u)} ${n(30 * v.u)} ${n(-10 * v.u)} ${n(26 * v.u)} ${n(22 * v.u)}z`,
					'holiday-island'
				),
				rect(0, sea, v.w, v.h, 'holiday-sea'),
				...row(9, (i) =>
					bar(
						x - (58 - i * 5) * v.u,
						sea + (10 + i * 17) * v.u,
						(116 - i * 10) * v.u,
						6 * v.u,
						'holiday-sun'
					)
				)
			];
		},
		stand: (v, ground) =>
			v.w > 700
				? [
						...parasol(v.w * 0.43, ground.y(0.43), v.u, 'holiday-parasol'),
						...parasol(v.w * 0.66, ground.y(0.66), v.u, 'holiday-sea')
					]
				: parasol(v.w * 0.24, ground.y(0.24), v.u, 'holiday-parasol')
	},
	'mountain-stage-5': {
		finish: 'flag',
		flag: 'mountain-flag',
		pole: 'paper',
		road: 'mountain-road',
		back: (v) => [
			...row(v.w / (118 * v.u) + 1, (i) =>
				summit(
					(i * 118 + 24) * v.u,
					v.far - (30 + mix(i, 41) * 84) * v.u,
					(104 + mix(i) * 40) * v.u,
					v.far + 130 * v.u,
					i % 2 ? 'mountain-far-1' : 'mountain-far-2',
					'paper'
				)
			),
			rect(0, v.far + 110 * v.u, v.w, v.h, 'mountain-mid'),
			...row(v.w / (150 * v.u) + 1, (i) =>
				summit(
					(i * 150 - 10) * v.u,
					v.far + (18 + mix(i, 29) * 44) * v.u,
					130 * v.u,
					v.far + 130 * v.u,
					'mountain-mid'
				)
			)
		]
	},
	'half-marathon': {
		finish: 'flag',
		flag: 'half-flag',
		pole: 'half-ink',
		road: 'half-road',
		back: (v) => {
			const deck = v.far + 8 * v.u;
			const arch = 104 * v.u;
			return [
				circle(v.w * 0.34, v.far - 80 * v.u, 32 * v.u, 'paper'),
				...row(v.w / (46 * v.u) + 1, (i) =>
					rect(
						(i * 46 - 8) * v.u,
						v.far - (18 + mix(i) * 84) * v.u,
						40 * v.u,
						240 * v.u,
						i % 2 ? 'half-city-1' : 'half-city-2'
					)
				),
				rect(0, deck, v.w, v.h, 'half-water'),
				...row<Shape>(v.w / arch + 1, (i) => [
					{
						d: `M${n(i * arch - 30 * v.u)} ${n(deck)}a${n(arch / 2)} ${n(48 * v.u)} 0 0 1 ${n(arch)} 0`,
						stroke: 'half-stone',
						width: 9 * v.u
					},
					rect(i * arch - 36 * v.u, deck - 6 * v.u, 12 * v.u, 60 * v.u, 'half-stone')
				]),
				rect(0, deck - 5 * v.u, v.w, 12 * v.u, 'half-stone')
			];
		}
	},
	marathon: {
		finish: 'gate',
		flag: 'marathon-flag',
		pole: 'marathon-flag',
		road: 'marathon-road',
		back: (v) => [
			circle(v.w * 0.3, v.far - 66 * v.u, 36 * v.u, 'marathon-sun'),
			...row(v.w / (52 * v.u) + 1, (i) =>
				rect(
					(i * 52 - 10) * v.u,
					v.far - (20 + mix(i, 71) * 104) * v.u,
					46 * v.u,
					v.h,
					i % 2 ? 'marathon-city-1' : 'marathon-city-2'
				)
			),
			...row<Shape>(v.w / (70 * v.u) + 1, (i) => {
				const y = v.far + (62 - mix(i, 47) * 62) * v.u;
				return [
					rect((i * 70 - 14) * v.u, y, 60 * v.u, v.h, 'marathon-city-3'),
					...row<Shape>(9, (k) =>
						mix(i * 9 + k, 61) > 0.42
							? [
									rect(
										(i * 70 - 4 + (k % 3) * 15) * v.u,
										y + (12 + Math.floor(k / 3) * 22) * v.u,
										8 * v.u,
										11 * v.u,
										'marathon-window'
									)
								]
							: []
					)
				];
			})
		]
	},
	'trail-stage-5': {
		finish: 'flag',
		flag: 'trail-flag',
		pole: 'trail-ink',
		road: 'trail-road',
		back: (v) => [
			...row(v.w / (150 * v.u) + 1, (i) =>
				summit(
					(i * 150 + 70) * v.u,
					v.far - (24 + mix(i, 41) * 60) * v.u,
					150 * v.u,
					v.far + 100 * v.u,
					i % 2 ? 'trail-far-1' : 'trail-far-2'
				)
			),
			rect(0, v.far + 64 * v.u, v.w, v.h, 'trail-wood-1'),
			...row(v.w / (42 * v.u) + 1, (i) =>
				pine((i * 42 + 8) * v.u, v.far + (72 + mix(i, 31) * 20) * v.u, 84 * v.u, 'trail-wood-1')
			),
			rect(0, v.far + 112 * v.u, v.w, v.h, 'trail-wood-2'),
			...row(v.w / (56 * v.u) + 1, (i) =>
				pine((i * 56 - 8) * v.u, v.far + (120 + mix(i, 29) * 18) * v.u, 104 * v.u, 'trail-wood-2')
			)
		],
		stand: (v, ground) =>
			[0.03, 0.12, 0.2, 0.43, 0.5, 0.7].flatMap((at, i) =>
				ground.free(at)
					? [pine(v.w * at, ground.y(at) + 8, (100 - ((i * 37) % 50)) * v.u, 'trail-tree')]
					: []
			)
	},
	fitness: {
		finish: 'flag',
		flag: 'fitness-sun',
		pole: 'fitness-ink',
		road: 'paper',
		lanes: 'paper',
		back: (v) => [
			...(
				[
					[1, 'fitness-track-1'],
					[0.84, 'fitness-lane'],
					[0.825, 'fitness-track-2'],
					[0.66, 'fitness-lane'],
					[0.645, 'fitness-track-3']
				] as const
			).map(([k, fill]) =>
				ellipse(v.w * 0.6, v.h, v.w * 0.8 * k, (v.h - v.far + 96 * v.u) * k, fill)
			),
			circle(v.w * 0.14, v.far - 66 * v.u, 22 * v.u, 'fitness-sun')
		]
	}
};

/** The goal's marker, standing where the season ends. */
export function finishShapes(world: World, x: number, y: number): readonly Shape[] {
	if (world.finish === 'gate')
		return [
			rect(x - 58, y - 52, 6, 56, world.flag),
			rect(x - 6, y - 52, 6, 56, world.flag),
			rect(x - 58, y - 56, 58, 19, world.flag),
			...row(7, (i) => rect(x - 53.5 + i * 7, y - (i % 2 ? 46.5 : 51.5), 7, 5, 'paper'))
		];
	return [
		{ d: `M${n(x)} ${n(y)}v-46`, stroke: world.pole, width: 3.5 },
		path(`M${n(x)} ${n(y - 46)}h-32l8 10-8 10h32z`, world.flag)
	];
}
