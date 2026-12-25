// @vitest-environment jsdom
// SPDX-License-Identifier: Apache-2.0
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { dragBars, type DragHandlers } from './drag.svelte';

/**
 * jsdom has no layout, so the hit test the drag asks the document for is stubbed: `hit`
 * holds the nodes `document.elementsFromPoint` reports for every point.
 */
let hit: Element[] = [];
/** Every attachment's cleanup, run after each test so no drag outlives its test. */
let cleanups: Array<() => void> = [];

function pointer(type: string, init: PointerEventInit = {}): PointerEvent {
	return new PointerEvent(type, {
		bubbles: true,
		pointerId: 1,
		pointerType: 'mouse',
		button: 0,
		...init
	});
}

function setup(overrides: Partial<DragHandlers> = {}) {
	const handlers: DragHandlers = {
		canDrop: () => true,
		onDrop: vi.fn(),
		onLive: vi.fn(),
		...overrides
	};
	document.body.innerHTML = `
		<div id="grid">
			<div data-day="2026-12-26"><div class="bar" data-drag="s1"></div></div>
			<div data-day="2026-12-27"></div>
		</div>`;
	const grid = document.getElementById('grid') as HTMLDivElement;
	const bar = grid.querySelector('.bar') as HTMLElement;
	const dayA = grid.querySelector('[data-day="2026-12-26"]') as HTMLElement;
	const dayB = grid.querySelector('[data-day="2026-12-27"]') as HTMLElement;
	const cleanup = dragBars(handlers)(grid) as () => void;
	cleanups.push(cleanup);
	return { handlers, grid, bar, dayA, dayB, cleanup };
}

/** A mouse press, a pull past the 6 px threshold, so the drag is live. */
function liveDrag(bar: HTMLElement) {
	bar.dispatchEvent(pointer('pointerdown', { clientX: 10, clientY: 10 }));
	bar.dispatchEvent(pointer('pointermove', { clientX: 20, clientY: 10 }));
}

beforeEach(() => {
	hit = [];
	document.elementsFromPoint = () => hit;
});

afterEach(() => {
	// A drag a test left live would keep its document listeners and leak into the next
	// test; the grid going away ends it, as it does in the page.
	for (const cleanup of cleanups) cleanup();
	cleanups = [];
	vi.useRealTimers();
	document.body.innerHTML = '';
});

describe('mouse dragging', () => {
	it('begins past the pull threshold, highlights the day under the pointer and drops', () => {
		const { handlers, grid, bar, dayB } = setup();
		liveDrag(bar);
		expect(handlers.onLive).toHaveBeenCalledWith(true);
		expect(bar.classList.contains('lifted')).toBe(true);
		expect(grid.classList.contains('dragging')).toBe(true);
		expect(document.body.querySelector('.cal-ghost')).not.toBeNull();

		// The hit test skips nodes outside a day and finds the day itself.
		hit = [grid, dayB];
		bar.dispatchEvent(pointer('pointermove', { clientX: 30, clientY: 10 }));
		expect(dayB.classList.contains('over')).toBe(true);

		bar.dispatchEvent(pointer('pointerup', { clientX: 30, clientY: 10 }));
		expect(handlers.onDrop).toHaveBeenCalledWith('s1', '2026-12-27');
		expect(handlers.onLive).toHaveBeenLastCalledWith(false);
		expect(document.body.querySelector('.cal-ghost')).toBeNull();
		expect(bar.classList.contains('lifted')).toBe(false);
		expect(grid.classList.contains('dragging')).toBe(false);
		expect(dayB.classList.contains('over')).toBe(false);
	});

	it('does not begin below the pull threshold and ends quietly on release', () => {
		const { handlers, bar } = setup();
		bar.dispatchEvent(pointer('pointerdown', { clientX: 10, clientY: 10 }));
		bar.dispatchEvent(pointer('pointermove', { clientX: 13, clientY: 10 }));
		expect(handlers.onLive).not.toHaveBeenCalled();
		bar.dispatchEvent(pointer('pointerup', { clientX: 13, clientY: 10 }));
		expect(handlers.onDrop).not.toHaveBeenCalled();
		expect(handlers.onLive).not.toHaveBeenCalled();
	});

	it('moves the over highlight between days and clears it over empty space', () => {
		const { bar, dayA, dayB } = setup();
		liveDrag(bar);
		hit = [dayA];
		bar.dispatchEvent(pointer('pointermove', { clientX: 25, clientY: 10 }));
		expect(dayA.classList.contains('over')).toBe(true);
		hit = [dayB];
		bar.dispatchEvent(pointer('pointermove', { clientX: 30, clientY: 10 }));
		expect(dayA.classList.contains('over')).toBe(false);
		expect(dayB.classList.contains('over')).toBe(true);
		hit = [];
		bar.dispatchEvent(pointer('pointermove', { clientX: 35, clientY: 10 }));
		expect(dayB.classList.contains('over')).toBe(false);
	});

	it('drops nothing on a day that canDrop refuses', () => {
		const { handlers, bar, dayB } = setup({ canDrop: () => false });
		liveDrag(bar);
		hit = [dayB];
		bar.dispatchEvent(pointer('pointermove', { clientX: 30, clientY: 10 }));
		expect(dayB.classList.contains('over')).toBe(false);
		bar.dispatchEvent(pointer('pointerup', { clientX: 30, clientY: 10 }));
		expect(handlers.onDrop).not.toHaveBeenCalled();
		expect(handlers.onLive).toHaveBeenLastCalledWith(false);
	});
});

describe('touch dragging', () => {
	it('begins after the hold delay and blocks scrolling only while live', () => {
		vi.useFakeTimers();
		const { handlers, bar } = setup();
		bar.dispatchEvent(pointer('pointerdown', { pointerType: 'touch', clientX: 10, clientY: 10 }));
		expect(handlers.onLive).not.toHaveBeenCalled();
		vi.advanceTimersByTime(260);
		expect(handlers.onLive).toHaveBeenCalledWith(true);

		const scroll = new Event('touchmove', { cancelable: true });
		document.dispatchEvent(scroll);
		expect(scroll.defaultPrevented).toBe(true);

		bar.dispatchEvent(pointer('pointerup', { pointerType: 'touch' }));
		expect(handlers.onLive).toHaveBeenLastCalledWith(false);
		const after = new Event('touchmove', { cancelable: true });
		document.dispatchEvent(after);
		expect(after.defaultPrevented).toBe(false);
	});

	it('lets a finger that moves before the hold scroll instead of dragging', () => {
		vi.useFakeTimers();
		const { handlers, bar } = setup();
		bar.dispatchEvent(pointer('pointerdown', { pointerType: 'touch', clientX: 10, clientY: 10 }));
		bar.dispatchEvent(pointer('pointermove', { pointerType: 'touch', clientX: 30, clientY: 10 }));
		vi.advanceTimersByTime(300);
		expect(handlers.onLive).not.toHaveBeenCalled();
		bar.dispatchEvent(pointer('pointerup', { pointerType: 'touch' }));
		expect(handlers.onDrop).not.toHaveBeenCalled();
	});
});

describe('starting a drag', () => {
	it('refuses while canStart says no', () => {
		const { handlers, bar } = setup({ canStart: () => false });
		bar.dispatchEvent(pointer('pointerdown', { clientX: 10, clientY: 10 }));
		bar.dispatchEvent(pointer('pointermove', { clientX: 30, clientY: 10 }));
		expect(handlers.onLive).not.toHaveBeenCalled();
	});

	it('starts when canStart says yes', () => {
		const { handlers, bar } = setup({ canStart: () => true });
		liveDrag(bar);
		expect(handlers.onLive).toHaveBeenCalledWith(true);
	});

	it('ignores a secondary button', () => {
		const { handlers, bar } = setup();
		bar.dispatchEvent(pointer('pointerdown', { button: 2, clientX: 10, clientY: 10 }));
		bar.dispatchEvent(pointer('pointermove', { clientX: 30, clientY: 10 }));
		expect(handlers.onLive).not.toHaveBeenCalled();
	});

	it('ignores a press that is not on a draggable bar', () => {
		const { handlers, grid } = setup();
		grid.dispatchEvent(pointer('pointerdown', { clientX: 10, clientY: 10 }));
		grid.dispatchEvent(pointer('pointermove', { clientX: 30, clientY: 10 }));
		expect(handlers.onLive).not.toHaveBeenCalled();
	});

	it('ignores a second press while a drag is pending', () => {
		const { handlers, bar } = setup();
		bar.dispatchEvent(pointer('pointerdown', { pointerId: 1, clientX: 10, clientY: 10 }));
		bar.dispatchEvent(pointer('pointerdown', { pointerId: 2, clientX: 50, clientY: 50 }));
		// The first pointer still owns the drag: its move begins it.
		bar.dispatchEvent(pointer('pointermove', { pointerId: 1, clientX: 30, clientY: 10 }));
		expect(handlers.onLive).toHaveBeenCalledWith(true);
	});

	it('ignores moves and releases from another pointer', () => {
		const { handlers, bar } = setup();
		bar.dispatchEvent(pointer('pointerdown', { pointerId: 1, clientX: 10, clientY: 10 }));
		bar.dispatchEvent(pointer('pointermove', { pointerId: 2, clientX: 30, clientY: 10 }));
		bar.dispatchEvent(pointer('pointerup', { pointerId: 2 }));
		expect(handlers.onLive).not.toHaveBeenCalled();
		bar.dispatchEvent(pointer('pointermove', { pointerId: 1, clientX: 30, clientY: 10 }));
		expect(handlers.onLive).toHaveBeenCalledWith(true);
	});
});

describe('ending a drag', () => {
	it('cancels a live drag with Escape and ignores other keys', () => {
		const { handlers, grid, bar } = setup();
		liveDrag(bar);
		document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
		expect(grid.classList.contains('dragging')).toBe(true);
		document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
		expect(handlers.onDrop).not.toHaveBeenCalled();
		expect(handlers.onLive).toHaveBeenLastCalledWith(false);
		expect(grid.classList.contains('dragging')).toBe(false);
		expect(document.body.querySelector('.cal-ghost')).toBeNull();
	});

	it('cancels on pointercancel without dropping', () => {
		const { handlers, bar } = setup();
		liveDrag(bar);
		bar.dispatchEvent(pointer('pointercancel'));
		expect(handlers.onDrop).not.toHaveBeenCalled();
		expect(handlers.onLive).toHaveBeenLastCalledWith(false);
	});

	it('swallows the click that follows a drop, once', () => {
		vi.useFakeTimers();
		const { grid, bar } = setup();
		liveDrag(bar);
		bar.dispatchEvent(pointer('pointerup', { clientX: 20, clientY: 10 }));
		const first = new MouseEvent('click', { bubbles: true, cancelable: true });
		grid.dispatchEvent(first);
		expect(first.defaultPrevented).toBe(true);
		const second = new MouseEvent('click', { bubbles: true, cancelable: true });
		grid.dispatchEvent(second);
		expect(second.defaultPrevented).toBe(false);
	});

	it('stops swallowing clicks 50 ms after a drop', () => {
		vi.useFakeTimers();
		const { grid, bar } = setup();
		liveDrag(bar);
		bar.dispatchEvent(pointer('pointerup', { clientX: 20, clientY: 10 }));
		vi.advanceTimersByTime(50);
		const click = new MouseEvent('click', { bubbles: true, cancelable: true });
		grid.dispatchEvent(click);
		expect(click.defaultPrevented).toBe(false);
	});

	it('leaves a click alone when no drop happened', () => {
		const { grid } = setup();
		const click = new MouseEvent('click', { bubbles: true, cancelable: true });
		grid.dispatchEvent(click);
		expect(click.defaultPrevented).toBe(false);
	});

	it('suppresses the context menu and native drag only while dragging', () => {
		const { grid, bar } = setup();
		const before = new Event('contextmenu', { cancelable: true });
		grid.dispatchEvent(before);
		expect(before.defaultPrevented).toBe(false);
		bar.dispatchEvent(pointer('pointerdown', { clientX: 10, clientY: 10 }));
		const during = new Event('contextmenu', { cancelable: true });
		grid.dispatchEvent(during);
		expect(during.defaultPrevented).toBe(true);
		const native = new Event('dragstart', { cancelable: true });
		grid.dispatchEvent(native);
		expect(native.defaultPrevented).toBe(true);
	});
});

describe('cleanup', () => {
	it('ends a live drag and removes every listener when the grid goes', () => {
		const { handlers, grid, bar, cleanup } = setup();
		liveDrag(bar);
		cleanup();
		expect(handlers.onLive).toHaveBeenLastCalledWith(false);
		expect(grid.classList.contains('dragging')).toBe(false);
		expect(document.body.querySelector('.cal-ghost')).toBeNull();
		// The listeners are gone: a new press starts nothing.
		bar.dispatchEvent(pointer('pointerdown', { clientX: 10, clientY: 10 }));
		bar.dispatchEvent(pointer('pointermove', { clientX: 30, clientY: 10 }));
		expect(handlers.onLive).toHaveBeenCalledTimes(2);
	});

	it('cleans up quietly when no drag is pending', () => {
		const { grid, cleanup } = setup();
		cleanup();
		grid.dispatchEvent(pointer('pointerdown', { clientX: 10, clientY: 10 }));
		grid.dispatchEvent(pointer('pointermove', { clientX: 30, clientY: 10 }));
		// Nothing happens and nothing throws.
		expect(document.body.querySelector('.cal-ghost')).toBeNull();
	});
});
