// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it, vi } from 'vitest';
import type { Block } from '../../application/queries/activity-calendar';
import { blend, paint, sportColor } from './blocks-canvas';

const block = (id: string, more: Partial<Block> = {}): Block => ({
	id,
	sport: 'ride',
	left: 0,
	width: 0.1,
	bottom: 0,
	height: 0.5,
	unmeasured: false,
	...more
});
const still = (...blocks: Block[]) => blend([], blocks, 1);

describe('blend', () => {
	it('moves a block that is in both pictures and ends exactly in place', () => {
		const from = still(block('a'));
		const to = [block('a', { left: 0.8, height: 0.1 })];
		expect(blend(from, to, 0)[0]).toMatchObject({ left: 0, height: 0.5, alpha: 1 });
		const half = blend(from, to, 0.5)[0];
		expect(half.left).toBeGreaterThan(0.4);
		expect(half.left).toBeLessThan(0.8);
		expect(blend(from, to, 1)).toEqual([{ ...to[0], alpha: 1 }]);
	});
	it('fades a new block in and an old one out, without moving either', () => {
		const between = blend(still(block('old', { left: 0.3 })), [block('new', { left: 0.6 })], 0.25);
		expect(between).toEqual([
			{ ...block('old', { left: 0.3 }), alpha: 0.5 },
			{ ...block('new', { left: 0.6 }), alpha: 0.5 }
		]);
		expect(blend(still(block('old')), [], 0.5)).toEqual([]);
	});
	it('goes on from halfway when the period changes during the movement', () => {
		const half = blend(still(block('a')), [block('a', { left: 0.8 })], 0.5);
		expect(blend(half, [block('a')], 0)[0].left).toBe(half[0].left);
	});
});

describe('paint', () => {
	const draw = (blocks: Block[]) => {
		const pen = {
			beginPath: vi.fn(),
			rect: vi.fn(),
			roundRect: vi.fn(),
			fill: vi.fn(),
			stroke: vi.fn()
		};
		paint(
			pen as unknown as CanvasRenderingContext2D,
			still(...blocks),
			'week',
			{ width: 100, height: 200, floor: 250 },
			{ ride: 'r', run: 'u', swim: 's', row: 'w', other: 'o' }
		);
		return pen;
	};
	it('stands blocks on the floor and draws one path per color', () => {
		const pen = draw([block('a'), block('b', { bottom: 0.5 }), block('c', { sport: 'run' })]);
		expect(pen.fill).toHaveBeenCalledTimes(2);
		expect(pen.roundRect.mock.calls[0].slice(0, 4)).toEqual([0, 152, 10, 98]);
		expect(pen.roundRect.mock.calls[1].slice(0, 4)).toEqual([0, 52, 10, 98]);
	});
	it('outlines an activity without time instead of giving it a length', () => {
		const pen = draw([block('a', { unmeasured: true, height: 0 })]);
		expect(pen.stroke).toHaveBeenCalledOnce();
		expect(pen.fill).not.toHaveBeenCalled();
	});
	it('gives every unknown sport the shared color', () => {
		expect(['ride', 'run', 'swim', 'rowing'].map(sportColor)).toEqual([
			'ride',
			'run',
			'swim',
			'other'
		]);
	});
});
