// SPDX-License-Identifier: Apache-2.0
import type { MapSize, MapView } from '../map/viewport';

/**
 * The ground under the roads when there is no map: flat patches of land in a few close tones.
 * It says nothing about the real place, so it has no roads, water or names. One square of
 * patches repeats without a seam, sticks to the ground, and doubles or halves with the zoom,
 * so a patch is always about 30 to 90 pixels.
 */

/** One flat patch: corners as x,y pairs in the square, which may reach over its edges. */
export type Patch = Readonly<{ tone: number; corners: readonly number[] }>;

/** The side of the repeating square, in its own pixels. */
export const LAND_SIZE = 768;
/** How many patches there are along one side of the square. */
const CELLS = 16;

/** Cut a polygon to the side of the line halfway between two centres where the first lies. */
function nearer(corners: number[], ax: number, ay: number, bx: number, by: number): number[] {
	const [nx, ny] = [bx - ax, by - ay];
	const limit = (nx * (ax + bx) + ny * (ay + by)) / 2;
	const kept: number[] = [];
	for (let i = 0; i < corners.length; i += 2) {
		const [x, y] = [corners[i], corners[i + 1]];
		const next = (i + 2) % corners.length;
		const [u, v] = [corners[next], corners[next + 1]];
		const [here, there] = [nx * x + ny * y - limit, nx * u + ny * v - limit];
		if (here <= 0) kept.push(x, y);
		if (here < 0 !== there < 0 && here !== there) {
			const t = here / (here - there);
			kept.push(x + (u - x) * t, y + (v - y) * t);
		}
	}
	return kept;
}

/** The patches of one square: every point belongs to the nearest of a jittered grid of centres. */
export function landPatches(tones: number): Patch[] {
	let seed = 11;
	/** The same patches on every visit and device. */
	const random = () => (seed = (seed * 16_807) % 2_147_483_647) / 2_147_483_647;
	const step = LAND_SIZE / CELLS;
	const centres = Array.from({ length: CELLS * CELLS }, (_, i) => ({
		x: (Math.floor(i / CELLS) + 0.1 + random() * 0.8) * step,
		y: ((i % CELLS) + 0.1 + random() * 0.8) * step,
		tone: Math.floor(random() * tones)
	}));
	return centres.map(({ x, y, tone }, i) => {
		const reach = step * 3;
		let corners = [
			...[x - reach, y - reach],
			...[x + reach, y - reach],
			...[x + reach, y + reach],
			...[x - reach, y + reach]
		];
		const [column, row] = [Math.floor(i / CELLS), i % CELLS];
		for (let dx = -2; dx <= 2; dx++)
			for (let dy = -2; dy <= 2; dy++) {
				if (!dx && !dy) continue;
				const [c, r] = [column + dx, row + dy];
				const [wrapC, wrapR] = [(c + CELLS) % CELLS, (r + CELLS) % CELLS];
				const other = centres[wrapC * CELLS + wrapR];
				corners = nearer(
					corners,
					x,
					y,
					other.x + ((c - wrapC) / CELLS) * LAND_SIZE,
					other.y + ((r - wrapR) / CELLS) * LAND_SIZE
				);
			}
		return { tone, corners };
	});
}

/** Draw the square once, in these colours; `drawLand` repeats it. */
export function landSquare(colours: readonly string[]): HTMLCanvasElement {
	const canvas = document.createElement('canvas');
	canvas.width = canvas.height = LAND_SIZE;
	const pen = canvas.getContext('2d');
	if (!pen) return canvas;
	pen.lineWidth = 1;
	for (const { tone, corners } of landPatches(colours.length)) {
		// The line closes the hairline between two neighbours.
		pen.fillStyle = pen.strokeStyle = colours[tone];
		/** Copies that reach into the square: a patch over an edge comes back at the other side. */
		const shifts = (side: 0 | 1) => {
			const along = corners.filter((_, i) => i % 2 === side);
			return [-LAND_SIZE, 0, LAND_SIZE].filter(
				(by) => Math.max(...along) + by > -1 && Math.min(...along) + by < LAND_SIZE + 1
			);
		};
		for (const left of shifts(0))
			for (const top of shifts(1)) {
				pen.beginPath();
				for (let i = 0; i < corners.length; i += 2)
					pen.lineTo(corners[i] + left, corners[i + 1] + top);
				pen.closePath();
				pen.fill();
				pen.stroke();
			}
	}
	return canvas;
}

/** The square's width on the map at its smallest, in CSS pixels; it grows to twice this. */
export const LAND_WIDTH = 520;

/**
 * Draw the ground once for a map of this size, one square larger than the map both ways: moving
 * and zooming then only shift and scale it (`landPlace`), without a pixel drawn again.
 */
export function drawLand(
	canvas: HTMLCanvasElement,
	square: CanvasImageSource,
	size: MapSize
): void {
	// One canvas pixel per CSS pixel: the tones are so close that sharper edges do not show.
	const [width, height] = [Math.ceil(size.width) + LAND_WIDTH, Math.ceil(size.height) + LAND_WIDTH];
	canvas.width = width;
	canvas.height = height;
	canvas.style.width = `${width}px`;
	canvas.style.height = `${height}px`;
	const pen = canvas.getContext('2d');
	const pattern = pen?.createPattern(square, 'repeat');
	if (!pen || !pattern) return;
	const scale = LAND_WIDTH / LAND_SIZE;
	pen.scale(scale, scale);
	pen.fillStyle = pattern;
	pen.fillRect(0, 0, width / scale, height / scale);
}

/** Where the drawn ground belongs for this view: a CSS translate and scale from 0 0. */
export function landPlace(view: MapView, size: MapSize) {
	const scale = view.scale / 700 / 2 ** Math.floor(Math.log2(view.scale / 700));
	const width = LAND_WIDTH * scale;
	/** Moves a place to the copy of the world that is in view. */
	const wrap = (value: number) => (((value % width) + width) % width) - width;
	return {
		x: wrap(size.width / 2 - view.x * view.scale),
		y: wrap(size.height / 2 - view.y * view.scale),
		scale
	};
}
