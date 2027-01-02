// SPDX-License-Identifier: Apache-2.0
/**
 * @file A canvas without a screen, for tests of the pictures that are painted on one. It paints
 * nothing, but it remembers every call and refuses a number or a color that a browser would skip in
 * silence, such as NaN.
 */
import { vi } from 'vitest';
import type { Painted, Press } from './paint.js';

/** One call on the canvas: its name and what was given to it. */
export type CanvasCall = Readonly<{ name: string; args: readonly unknown[] }>;

/** Refuses a value that no browser can paint. */
function check(name: string, value: unknown) {
	if (typeof value === 'number' && !Number.isFinite(value)) throw new Error(`${name}: ${value}`);
	if (typeof value === 'string' && /NaN|undefined|null|Infinity/.test(value))
		throw new Error(`${name}: ${value}`);
	if (value === undefined && name !== 'fill') throw new Error(`${name}: nothing given`);
}

/** The shapes of a browser, which Node does not have. */
class FakePath {
	constructor(text?: string | FakePath) {
		if (typeof text === 'string') check('Path2D', text);
	}
}
for (const name of ['moveTo', 'lineTo', 'quadraticCurveTo', 'bezierCurveTo', 'arc', 'ellipse'])
	Object.assign(FakePath.prototype, {
		[name]: (...args: unknown[]) => args.forEach((v) => check(name, v))
	});
for (const name of ['rect', 'roundRect', 'closePath', 'addPath'])
	Object.assign(FakePath.prototype, {
		[name]: (...args: unknown[]) => args.forEach((v) => check(name, v))
	});

/** A canvas to paint on, and the list of everything that was painted. */
export function fakeCanvas() {
	vi.stubGlobal('Path2D', FakePath);
	const calls: CanvasCall[] = [];
	const state: Record<string, unknown> = {
		globalAlpha: 1,
		fillStyle: 'black',
		strokeStyle: 'black'
	};
	const gradient = {
		addColorStop: (...args: unknown[]) => args.forEach((v) => check('addColorStop', v))
	};
	const ctx = new Proxy(state, {
		get: (_, name: string) =>
			name in state
				? state[name]
				: (...args: unknown[]) => {
						args.flat().forEach((value) => check(name, value));
						calls.push({ name, args });
						if (name === 'getTransform') return { a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 };
						return name.startsWith('create') ? gradient : undefined;
					},
		set: (_, name: string, value: unknown) => {
			check(name, value);
			state[name] = value;
			calls.push({ name, args: [value] });
			return true;
		}
	}) as unknown as CanvasRenderingContext2D;
	return { ctx, calls };
}

/** Gives a scene empty pictures in the right sizes, as if the painter had painted them. */
export function fillPress(press: Press) {
	press.fill(
		press.jobs.map(({ box, scales }): Painted => ({
			box,
			sizes: scales.map(
				(k) =>
					({
						width: Math.ceil(box[2] * k),
						height: Math.ceil(box[3] * k),
						close: () => undefined
					}) as ImageBitmap
			)
		}))
	);
}

/**
 * Lets a worker's drawing make its own canvases, as `OffscreenCanvas` does. Every canvas has its own
 * size; what is painted on any of them lands in the one list `calls`.
 */
export function fakeOffscreen() {
	const { ctx, calls } = fakeCanvas();
	vi.stubGlobal(
		'ImageData',
		class {
			data: Uint8ClampedArray;
			constructor(
				public width: number,
				public height: number
			) {
				if (!(width >= 1 && height >= 1)) throw new Error(`ImageData: ${width} by ${height}`);
				this.data = new Uint8ClampedArray(width * height * 4);
			}
		}
	);
	vi.stubGlobal(
		'OffscreenCanvas',
		class {
			constructor(
				public width: number,
				public height: number
			) {
				check('OffscreenCanvas', width);
				check('OffscreenCanvas', height);
				if (width < 1 || height < 1) throw new Error(`OffscreenCanvas: ${width} by ${height}`);
			}
			/** The tools to paint on this canvas. */
			getContext() {
				return new Proxy(ctx, {
					get: (target, name: string) => {
						if (name === 'canvas') return this;
						// Half of every canvas is empty, from the top.
						if (name === 'getImageData')
							return (_x: number, _y: number, w: number, h: number) => ({
								data: new Uint8ClampedArray(w * h * 4).fill(255, 4 * w * Math.floor(h / 2))
							});
						return Reflect.get(target, name);
					}
				});
			}
		}
	);
	return { calls };
}
