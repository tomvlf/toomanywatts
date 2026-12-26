// SPDX-License-Identifier: Apache-2.0
import type { LoadTile } from './tiles';

/**
 * A light map tile in night colours. Only its brightness counts: the lightest ground becomes
 * `ground`, the darkest writing becomes `names`. Woods, water, towns and wide roads are all
 * in the light half of the OpenStreetMap style, so they share the first quarter of the way and
 * stay dark enough for the roads drawn on top; the rest of the way is for names and borders.
 */
export type Channels = readonly [number, number, number];
/** The two colors that all others lie between. */
export type NightColours = Readonly<{ ground: Channels; names: Channels }>;

/** The side of a map picture, in pixels. */
const TILE = 256;
/** From white: where areas end, how far they reach, and where the full colour of names starts. */
const AREAS_END = 0.32;
/** How far areas go towards the color of names, from 0 to 1. */
const AREAS_SHARE = 0.24;
/** From here on the full color of names counts. */
const NAMES_FROM = 0.7;

/** How far a brightness (0 dark to 1 light) goes from the ground to the names, 0 to 1. */
export function nightShare(brightness: number): number {
	const dark = 1 - brightness;
	if (dark <= AREAS_END) return (AREAS_SHARE * dark) / AREAS_END;
	const t = Math.min(1, (dark - AREAS_END) / (NAMES_FROM - AREAS_END));
	return AREAS_SHARE + (1 - AREAS_SHARE) * t * t * (3 - 2 * t);
}

/** Brightness of a color as a tile counts it, 0 to 255. */
const brightness = (red: number, green: number, blue: number) =>
	(red * 77 + green * 150 + blue * 29) >> 8;

/** The night colour of each of the 256 steps of brightness. */
export function nightSteps({ ground, names }: NightColours): Uint8ClampedArray {
	const steps = new Uint8ClampedArray(256 * 3);
	for (let step = 0; step < 256; step++) {
		const share = nightShare(step / 255);
		for (let c = 0; c < 3; c++)
			steps[step * 3 + c] = Math.round(ground[c] + (names[c] - ground[c]) * share);
	}
	return steps;
}

/** Recolour pixels in place; what is transparent stays so. */
export function darken(pixels: Uint8ClampedArray, steps: Uint8ClampedArray): void {
	for (let i = 0; i < pixels.length; i += 4) {
		const at = brightness(pixels[i], pixels[i + 1], pixels[i + 2]) * 3;
		pixels[i] = steps[at];
		pixels[i + 1] = steps[at + 1];
		pixels[i + 2] = steps[at + 2];
	}
}

/** Load tiles in night colours: each is recoloured once, when it arrives, then only drawn. */
export function nightTiles(load: LoadTile, colours: NightColours): LoadTile {
	const steps = nightSteps(colours);
	return async (url, signal) => {
		const day = await load(url, signal);
		const canvas = document.createElement('canvas');
		canvas.width = canvas.height = TILE;
		// Kept out of the GPU: its pixels are read back right away.
		const pen = canvas.getContext('2d', { willReadFrequently: true });
		if (!pen) throw new Error('no canvas for map tiles');
		pen.drawImage(day, 0, 0, TILE, TILE);
		const image = pen.getImageData(0, 0, TILE, TILE);
		darken(image.data, steps);
		pen.putImageData(image, 0, 0);
		return canvas;
	};
}
