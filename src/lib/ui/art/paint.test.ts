// SPDX-License-Identifier: Apache-2.0
import { afterEach, describe, expect, it, vi } from 'vitest';
import { fakeCanvas, fillPress } from './canvas.fixture';
import { MOVING } from './moving.js';
import { PAINT } from './paint.js';

afterEach(() => vi.unstubAllGlobals());

/** What a drawing does on the canvas, without the saving and restoring around it. */
function painted(text: string, color?: string) {
	const { ctx, calls } = fakeCanvas();
	PAINT.art(ctx, text, color);
	return calls.filter(({ name }) => !/^(save|restore)$/.test(name));
}

describe('reading a drawing', () => {
	it('gives the parts as a tree and finds a part by its id', () => {
		const { root, ids } = PAINT.read(
			'<defs><clipPath id="cut1"><rect x="1" y="2" width="3" height="4"/></clipPath></defs><g opacity=".5"><circle r="2"/></g>'
		);
		expect(root.parts.map(({ name }) => name)).toEqual(['defs', 'g']);
		expect(root.parts[1]!.parts[0]!.has).toEqual({ r: '2' });
		expect(ids.get('cut1')!.parts[0]!.has.height).toBe('4');
	});

	it('keeps the first of two equal names, as a browser does', () => {
		expect(PAINT.read('<path fill="#111" fill="#222"/>').root.parts[0]!.has.fill).toBe('#111');
	});
});

describe('painting a drawing', () => {
	it('moves, turns and scales before it paints', () => {
		const names = painted(
			'<g transform="translate(3 4) rotate(90) scale(2)"><path d="M0 0H4"/></g>'
		).map(({ name, args }) => `${name} ${args.join(' ')}`);
		const at = (start: string) => names.findIndex((name) => name.startsWith(start));
		expect(names[at('translate')]).toBe('translate 3 4');
		expect(at('translate')).toBeLessThan(at('rotate'));
		expect(at('rotate')).toBeLessThan(at('scale'));
		expect(names[at('scale')]).toBe('scale 2 2');
		expect(at('scale')).toBeLessThan(at('fill '));
	});

	it('uses the color of the drawing where the drawing leaves it open', () => {
		const calls = painted('<path d="M0 0H4" fill="currentColor"/>', '#123456');
		expect(calls).toContainEqual({ name: 'fillStyle', args: ['#123456'] });
	});

	it('draws a line without filling it', () => {
		const calls = painted('<path d="M0 0H4" fill="none" stroke="#abcdef" stroke-width="3"/>');
		expect(calls.map(({ name }) => name)).not.toContain('fill');
		expect(calls).toContainEqual({ name: 'lineWidth', args: [3] });
		expect(calls.at(-1)!.name).toBe('stroke');
	});
});

describe('the pictures of a scene', () => {
	it('copies the smallest size that is still sharp', () => {
		const { ctx, calls } = fakeCanvas();
		const press = PAINT.press();
		const copy = press.add('<circle r="5"/>', [-5, -5, 10, 10], 4);
		fillPress(press);
		/** The width in pixels of the picture that is copied for a size on the screen. */
		const used = (scale: number) => {
			copy(ctx, scale);
			return (calls.at(-1)!.args[0] as ImageBitmap).width;
		};
		expect([used(4), used(2), used(1.5), used(0.2), used(9)]).toEqual([40, 20, 20, 10, 40]);
	});

	it('copies only the strip of a sheet that is asked for', () => {
		const { ctx, calls } = fakeCanvas();
		const press = PAINT.press();
		const copy = press.sheet('<path d="M0 0H9"/>', [0, 0, 100, 200], 2);
		fillPress(press);
		copy(ctx, 5, 0, 50, 80);
		const [, , top, , long, x, y] = calls.at(-1)!.args;
		expect([top, long, x, y]).toEqual([100, 60, 5, 50]);
		const before = calls.length;
		copy(ctx, 0, 0, 90, 90);
		expect(calls.length).toBe(before);
	});
});

describe('the one who moves', () => {
	/** The frame of a file that is copied for a moment: its column and its row. */
	const frameAt = (phase: number) => {
		const { ctx, calls } = fakeCanvas();
		const sheet = { width: 800, height: 300 } as ImageBitmap;
		MOVING.frame(ctx, 'cyclist', [sheet], phase, 1);
		const [, x, y] = calls.at(-1)!.args as [unknown, number, number];
		return [x / 100, y / 100];
	};

	it('goes through the frames once per stroke, also backwards', () => {
		expect(frameAt(0)).toEqual([0, 0]);
		expect(frameAt(0.5)).toEqual([4, 1]);
		expect(frameAt(7.5)).toEqual(frameAt(0.5));
		expect(frameAt(-0.5)).toEqual(frameAt(0.5));
	});
});
