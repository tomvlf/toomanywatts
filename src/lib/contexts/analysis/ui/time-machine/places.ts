// SPDX-License-Identifier: Apache-2.0
// The roads of the Time machine's nine places, as pure functions of the picture's size: where the
// riders go and which mountain they climb. TIME.place of src/lib/ui/art draws the land around it.
import { smooth, type Point, type Road } from './road';

/** The climbed mountain: middle, summit, foot and half its width. */
type Mount = Readonly<{ x: number; top: number; base: number; half: number }>;
/** The drawing box; `u` scales the motifs. */
type Box = Readonly<{ w: number; h: number; u: number; mount: Mount }>;

/** One place. */
type World = Readonly<{
	/** Middle, summit, foot and half width as shares of the picture. */
	mount?: readonly [number, number, number, number];
	/** Curved bends, or hairpins followed exactly. */
	curved: boolean;
	/** The bends of the road. */
	route: (box: Box) => Point[];
}>;

/** The road of a place, and how much larger everything is on a wide screen. */
export type PlaceRoad = Road & Readonly<{ u: number }>;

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

/** The nine places. */
const WORLDS: Readonly<Record<string, World>> = {
	ventoux: {
		mount: [0.62, 0.3, 0.98, 0.98],
		curved: false,
		route: hairpins(5, 1.1)
	},
	alpe: {
		mount: [0.63, 0.31, 1, 0.92],
		curved: false,
		route: hairpins(8, 0.92, 0.6)
	},
	galibier: {
		mount: [0.6, 0.31, 1.02, 1.05],
		curved: false,
		route: hairpins(6, 0.85, 0.7)
	},
	huy: {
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
		}
	},
	flat: {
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
		])
	},
	five: {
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
		])
	},
	ten: {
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
		])
	},
	halfway: {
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
		])
	},
	city: {
		curved: true,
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
		])
	}
};

/** A water race uses the lane geometry of an existing flat road; WATERTIME draws the water around it. */
const WATER_ROADS: Readonly<Record<string, string>> = {
	swim1500: 'flat',
	open3: 'five',
	open5: 'ten',
	row2000: 'five',
	head: 'halfway',
	rowhalf: 'city'
};

/** The ordinary or water world of a place. */
const worldOf = (id: string): World | undefined => WORLDS[id] ?? WORLDS[WATER_ROADS[id]!];

/** The places that have a road or a lane. */
export const PLACES = [...Object.keys(WORLDS), ...Object.keys(WATER_ROADS)];

/**
 * The mountain a place climbs at one size: middle, summit, foot and half its width, in pixels.
 * Null for a road without a mountain. The road of `placeRoad` runs up it.
 */
export function mountOf(id: string, w: number, h: number): Mount | null {
	const world = worldOf(id);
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

/** The road through a place at one size. */
export function placeRoad(id: string, w: number, h: number): PlaceRoad {
	const world = worldOf(id)!;
	const u = Math.min(1.7, Math.max(0.62, h / 390));
	const mount = mountOf(id, w, h) ?? { x: 0, top: 0, base: 0, half: 0 };
	const points = smooth(world.route({ w, h, u, mount }), world.curved);
	const end = points.at(-1)!;
	return {
		u,
		points,
		// Wider towards you.
		wide: (y) => (4.5 + 7.5 * Math.max(0, (y - end[1]) / (h - end[1]))) * u
	};
}
