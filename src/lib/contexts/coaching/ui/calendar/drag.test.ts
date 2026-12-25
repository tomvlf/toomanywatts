// @vitest-environment jsdom
// SPDX-License-Identifier: Apache-2.0
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { dragBars } from './drag.svelte';

/**
 * Pointer events jsdom does not know, sent as MouseEvents with the pointer fields
 * added. The drag reads only what these carry.
 */
function pointer(
	target: EventTarget,
	type: string,
	init: { x?: number; y?: number; id?: number; kind?: string; button?: number } = {}
): MouseEvent {
	const event = new MouseEvent(type, {
		bubbles: true,
		cancelable: true,
		clientX: init.x ?? 0,
		clientY: init.y ?? 0,
		button: init.button ?? 0
	});
	Object.defineProperties(event, {
		pointerId: { value: init.id ?? 1 },
		pointerType: { value: init.kind ?? 'mouse' }
	});
	target.dispatchEvent(event);
	return event;
}

let grid: HTMLDivElement;
let bar: HTMLDivElement;
let day: HTMLDivElement;
let other: HTMLDivElement;
/** The element the stubbed elementsFromPoint returns, as if the pointer were over it. */
let hit: Element | null;
let drops: [string, string][];
let lives: boolean[];
/** The handlers, mutable so a test can refuse a drop or a start mid-way. */
let handlers: {
	canDrop: (day: string, sessionId: string) => boolean;
	onDrop: (sessionId: string, day: string) => void;
	onLive: (live: boolean) => void;
	canStart?: () => boolean;
};
let detach: (() => void) | undefined;

beforeEach(() => {
	vi.useFakeTimers();
	document.body.innerHTML = '';
	grid = document.createElement('div');
	day = document.createElement('div');
	day.dataset.day = '2026-12-18';
	other = document.createElement('div');
	other.dataset.day = '2026-12-19';
	bar = document.createElement('div');
	bar.className = 'bar';
	bar.dataset.drag = 'session-1';
	day.append(bar);
	grid.append(day, other);
	document.body.append(grid);
	hit = null;
	// jsdom has no hit testing; the tests say what the pointer is over.
	document.elementsFromPoint = vi.fn(() => (hit ? [hit] : []));
	drops = [];
	lives = [];
	handlers = {
		canDrop: (day) => day === '2026-12-18' || day === '2026-12-19',
		onDrop: (id, day) => drops.push([id, day]),
		onLive: (live) => lives.push(live)
	};
	const attached = dragBars(handlers)(grid);
	detach = typeof attached === 'function' ? attached : undefined;
});

afterEach(() => {
	detach?.();
	detach = undefined;
	vi.useRealTimers();
	document.body.innerHTML = '';
});

/** Press the bar and pull the mouse far enough for the drag to begin. */
function startMouseDrag() {
	pointer(bar, 'pointerdown', { x: 10, y: 10 });
	pointer(grid, 'pointermove', { x: 30, y: 10 });
}

it('a mouse pull over 6 px drags, and a drop on a day moves the session', () => {
	startMouseDrag();
	expect(lives).toEqual([true]);
	expect(bar.classList.contains('lifted')).toBe(true);
	expect(grid.classList.contains('dragging')).toBe(true);
	expect(document.body.querySelector('.cal-ghost')).not.toBeNull();

	hit = day;
	pointer(grid, 'pointermove', { x: 40, y: 10 });
	expect(day.classList.contains('over')).toBe(true);

	pointer(grid, 'pointerup', { x: 40, y: 10 });
	expect(drops).toEqual([['session-1', '2026-12-18']]);
	expect(lives).toEqual([true, false]);
	expect(document.body.querySelector('.cal-ghost')).toBeNull();
	expect(bar.classList.contains('lifted')).toBe(false);
	expect(grid.classList.contains('dragging')).toBe(false);
	expect(day.classList.contains('over')).toBe(false);

	// The click that follows a drop is swallowed, so it does not choose a day.
	expect(pointer(grid, 'click').defaultPrevented).toBe(true);
	// And only that one click.
	expect(pointer(grid, 'click').defaultPrevented).toBe(false);
});

it('a pull of 6 px or less starts nothing', () => {
	pointer(bar, 'pointerdown', { x: 10, y: 10 });
	pointer(grid, 'pointermove', { x: 13, y: 14 });
	pointer(grid, 'pointerup', { x: 13, y: 14 });
	expect(lives).toEqual([]);
	expect(drops).toEqual([]);
	expect(pointer(grid, 'click').defaultPrevented).toBe(false);
});

it('a finger that moves before the hold scrolls instead of dragging', () => {
	pointer(bar, 'pointerdown', { x: 10, y: 10, kind: 'touch' });
	pointer(grid, 'pointermove', { x: 30, y: 10, kind: 'touch' });
	vi.advanceTimersByTime(300);
	pointer(grid, 'pointerup', { x: 30, y: 10, kind: 'touch' });
	expect(lives).toEqual([]);
	expect(drops).toEqual([]);
	expect(document.body.querySelector('.cal-ghost')).toBeNull();
});

it('a finger held 260 ms drags, and scrolling is blocked only then', () => {
	pointer(bar, 'pointerdown', { x: 10, y: 10, kind: 'touch' });
	// Before the hold begins, a touchmove scrolls.
	const early = new Event('touchmove', { cancelable: true });
	document.dispatchEvent(early);
	expect(early.defaultPrevented).toBe(false);

	vi.advanceTimersByTime(260);
	expect(lives).toEqual([true]);
	const held = new Event('touchmove', { cancelable: true });
	document.dispatchEvent(held);
	expect(held.defaultPrevented).toBe(true);

	hit = other;
	pointer(grid, 'pointermove', { x: 50, y: 10, kind: 'touch' });
	expect(other.classList.contains('over')).toBe(true);
	pointer(grid, 'pointerup', { x: 50, y: 10, kind: 'touch' });
	expect(drops).toEqual([['session-1', '2026-12-19']]);
	// The blocker is gone once the drag ends.
	const after = new Event('touchmove', { cancelable: true });
	document.dispatchEvent(after);
	expect(after.defaultPrevented).toBe(false);
});

it('Escape cancels a live drag and takes its listeners with it', () => {
	startMouseDrag();
	document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
	expect(lives).toEqual([true, false]);
	expect(drops).toEqual([]);
	expect(document.body.querySelector('.cal-ghost')).toBeNull();
	// The keydown listener is gone: another Escape changes nothing.
	document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
	expect(lives).toEqual([true, false]);
});

it('a drop on a day that refuses changes nothing', () => {
	handlers.canDrop = () => false;
	startMouseDrag();
	hit = day;
	pointer(grid, 'pointermove', { x: 40, y: 10 });
	expect(day.classList.contains('over')).toBe(false);
	pointer(grid, 'pointerup', { x: 40, y: 10 });
	expect(drops).toEqual([]);
	expect(lives).toEqual([true, false]);
});

it('a pointercancel ends the drag without a drop', () => {
	startMouseDrag();
	pointer(grid, 'pointercancel', { x: 30, y: 10 });
	expect(lives).toEqual([true, false]);
	expect(drops).toEqual([]);
	expect(document.body.querySelector('.cal-ghost')).toBeNull();
});

it('starts nothing when canStart refuses, outside a bar, or with another button', () => {
	handlers.canStart = () => false;
	startMouseDrag();
	expect(lives).toEqual([]);

	handlers.canStart = undefined;
	pointer(day, 'pointerdown', { x: 10, y: 10 });
	pointer(bar, 'pointerdown', { x: 10, y: 10, button: 2 });
	pointer(grid, 'pointermove', { x: 40, y: 10 });
	expect(lives).toEqual([]);
});

it('a context menu is prevented while a drag holds the pointer', () => {
	const quiet = new MouseEvent('contextmenu', { cancelable: true, bubbles: true });
	grid.dispatchEvent(quiet);
	expect(quiet.defaultPrevented).toBe(false);

	pointer(bar, 'pointerdown', { x: 10, y: 10 });
	const held = new MouseEvent('contextmenu', { cancelable: true, bubbles: true });
	grid.dispatchEvent(held);
	expect(held.defaultPrevented).toBe(true);
});

it('the cleanup ends a live drag and removes every listener', () => {
	startMouseDrag();
	detach?.();
	detach = undefined;
	expect(lives).toEqual([true, false]);
	expect(document.body.querySelector('.cal-ghost')).toBeNull();

	pointer(bar, 'pointerdown', { x: 10, y: 10 });
	pointer(grid, 'pointermove', { x: 40, y: 10 });
	expect(lives).toEqual([true, false]);
});
