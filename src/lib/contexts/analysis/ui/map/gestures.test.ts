// SPDX-License-Identifier: Apache-2.0
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { listenToMoves, ZOOM_STEP } from './gestures';

/** An element at 100, 50 on the page: enough of one to receive events, without a DOM. */
class Node extends EventTarget {
	getBoundingClientRect = () => ({ left: 100, top: 50 });
	setPointerCapture = vi.fn();
}
const send = (node: Node, type: string, fields: Record<string, unknown>) => {
	const event = Object.assign(new Event(type, { cancelable: true }), fields);
	node.dispatchEvent(event);
	return event;
};
const at = (pointerId: number, x: number, y: number) => ({
	pointerId,
	button: 0,
	clientX: 100 + x,
	clientY: 50 + y
});

describe('listenToMoves', () => {
	const pan = vi.fn();
	const zoom = vi.fn();
	let node: Node;
	let stop: () => void;
	beforeEach(() => {
		pan.mockClear();
		zoom.mockClear();
		node = new Node();
		stop = listenToMoves(node as unknown as HTMLElement, { pan, zoom });
	});

	it('pans with one finger, only between down and up', () => {
		send(node, 'pointermove', at(1, 10, 10));
		send(node, 'pointerdown', at(1, 10, 10));
		send(node, 'pointermove', at(1, 25, 4));
		send(node, 'pointerup', at(1, 25, 4));
		send(node, 'pointermove', at(1, 90, 90));
		expect(pan.mock.calls).toEqual([[15, -6]]);
		expect(zoom).not.toHaveBeenCalled();
		expect(node.setPointerCapture).toHaveBeenCalledWith(1);
	});

	it('leaves the other mouse buttons alone', () => {
		send(node, 'pointerdown', { ...at(1, 10, 10), button: 2 });
		send(node, 'pointermove', at(1, 25, 4));
		expect(pan).not.toHaveBeenCalled();
	});

	it('pinches around the middle of two fingers, which moves half as far as the finger', () => {
		send(node, 'pointerdown', at(1, 0, 0));
		send(node, 'pointerdown', at(2, 100, 0));
		send(node, 'pointermove', at(2, 200, 0));
		expect(zoom.mock.calls).toEqual([[2, { x: 100, y: 0 }]]);
		expect(pan.mock.calls).toEqual([[50, 0]]);
	});

	it('zooms the wheel under the pointer, limits one turn and keeps the page still', () => {
		const event = send(node, 'wheel', { clientX: 130, clientY: 90, deltaY: -5000 });
		expect(event.defaultPrevented).toBe(true);
		expect(zoom).toHaveBeenCalledWith(Math.exp(120 / 320), { x: 30, y: 40 });
	});

	it('pans with the arrows and zooms with + and -', () => {
		for (const key of ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', '+', '=', '-'])
			expect(send(node, 'keydown', { key }).defaultPrevented).toBe(true);
		expect(pan.mock.calls).toEqual([
			[60, 0],
			[-60, 0],
			[0, 60],
			[0, -60]
		]);
		expect(zoom.mock.calls).toEqual([[ZOOM_STEP], [ZOOM_STEP], [1 / ZOOM_STEP]]);
	});

	it('leaves other keys and browser shortcuts alone', () => {
		expect(send(node, 'keydown', { key: 'a' }).defaultPrevented).toBe(false);
		expect(send(node, 'keydown', { key: 'Enter' }).defaultPrevented).toBe(false);
		expect(send(node, 'keydown', { key: '+', ctrlKey: true }).defaultPrevented).toBe(false);
		expect(zoom).not.toHaveBeenCalled();
	});

	it('taps where a finger went down and up in place, a little tremble included', () => {
		const tap = vi.fn();
		stop();
		listenToMoves(node as unknown as HTMLElement, { pan, zoom, tap });
		send(node, 'pointerdown', at(1, 10, 10));
		send(node, 'pointermove', at(1, 12, 13));
		send(node, 'pointerup', at(1, 12, 13));
		expect(tap.mock.calls).toEqual([[{ x: 10, y: 10 }]]);
		expect(pan).not.toHaveBeenCalled();
		send(node, 'keydown', { key: 'Enter' });
		expect(tap.mock.calls[1]).toEqual([]);
	});

	it('does not tap after a drag, a pinch or a cancelled press', () => {
		const tap = vi.fn();
		stop();
		listenToMoves(node as unknown as HTMLElement, { pan, zoom, tap });
		send(node, 'pointerdown', at(1, 10, 10));
		send(node, 'pointermove', at(1, 40, 10));
		send(node, 'pointermove', at(1, 10, 10));
		send(node, 'pointerup', at(1, 10, 10));
		send(node, 'pointerdown', at(1, 10, 10));
		send(node, 'pointerdown', at(2, 60, 10));
		send(node, 'pointerup', at(2, 60, 10));
		send(node, 'pointerup', at(1, 10, 10));
		send(node, 'pointerdown', at(1, 10, 10));
		send(node, 'pointercancel', at(1, 10, 10));
		expect(tap).not.toHaveBeenCalled();
	});

	it('stops listening', () => {
		stop();
		send(node, 'keydown', { key: '+' });
		expect(zoom).not.toHaveBeenCalled();
	});
});
