// SPDX-License-Identifier: Apache-2.0
import type { Attachment } from 'svelte/attachments';

/**
 * Dragging a planned bar to another day, as the prototype does: a mouse pulls more than
 * 6 px, a finger holds 260 ms, and a finger that moves earlier scrolls. One attachment on
 * the month grid; every listener it adds is removed when the drag ends or the grid goes.
 */

export type DragHandlers = Readonly<{
	/** A day the dragged session may drop on: from today on, inside the plan, not the goal day. */
	canDrop: (day: string, sessionId: string) => boolean;
	/** Drop the session on the day. */
	onDrop: (sessionId: string, day: string) => void;
	/** Whether a drag is live, so the page defers redraws until it ends. */
	onLive: (live: boolean) => void;
	/** Whether a drag may start now; false while a glide transition owns the input. */
	canStart?: () => boolean;
}>;

/** How far a mouse must pull, and how long a finger must hold, before a drag begins. */
const PULL_PX = 6;
/** How long a finger must hold, in milliseconds. */
const HOLD_MS = 260;

/** A drag that is going on. */
type Drag = {
	/** The bar that is dragged. */
	bar: HTMLElement;
	/** The unique name of its session. */
	id: string;
	/** Which finger or mouse drags it. */
	pointerId: number;
	/** Where the drag began, from the left, in pixels. */
	x: number;
	/** Where the drag began, from the top, in pixels. */
	y: number;
	/** Whether it is a finger. */
	touch: boolean;
	/** Waits until the finger has held long enough. */
	timer: ReturnType<typeof setTimeout> | undefined;
	/** Whether the bar has come loose. */
	live: boolean;
	/** The copy of the bar that follows the finger. */
	ghost: HTMLElement | null;
	/** The distance between the finger and the corner of the bar, in pixels. */
	off: [number, number];
	/** The day under the finger; null when it cannot drop there. */
	over: HTMLElement | null;
};

/** Makes the bars in the month draggable. */
export function dragBars(handlers: DragHandlers): Attachment<HTMLDivElement> {
	return (grid) => {
		let drag: Drag | null = null;
		/** A drop swallows the click that follows it, so it does not choose a day. */
		let swallow = false;

		/** The day at a place on the screen, when the session may go there. */
		const target = (x: number, y: number, id: string): HTMLElement | null => {
			for (const node of document.elementsFromPoint(x, y)) {
				const day = node.closest<HTMLElement>('[data-day]');
				if (day?.dataset.day && handlers.canDrop(day.dataset.day, id)) return day;
			}
			return null;
		};

		/** Moves the copy of the bar along with the finger. */
		const follow = (x: number, y: number) => {
			if (!drag?.live || !drag.ghost) return;
			drag.ghost.style.translate = `${x - drag.x + drag.off[0]}px ${y - drag.y + drag.off[1]}px`;
			const over = target(x, y, drag.id);
			if (over !== drag.over) {
				drag.over?.classList.remove('over');
				over?.classList.add('over');
				drag.over = over;
			}
		};

		/** Scrolling is blocked only once the hold has begun, and never before. */
		const blockScroll = (event: TouchEvent) => {
			if (drag?.live) event.preventDefault();
		};
		/** Escape puts the session back. */
		const escape = (event: KeyboardEvent) => {
			if (event.key === 'Escape') end(false);
		};

		/** Picks the session up; a copy follows the finger. */
		const begin = () => {
			if (!drag) return;
			drag.live = true;
			const box = drag.bar.getBoundingClientRect();
			const ghost = drag.bar.cloneNode(true) as HTMLElement;
			ghost.classList.add('cal-ghost');
			ghost.style.cssText += `left:${box.x}px;top:${box.y}px;width:${box.width}px;height:${box.height}px;`;
			document.body.append(ghost);
			// A transformed ancestor moves the origin of a fixed child: measure and correct once.
			const at = ghost.getBoundingClientRect();
			drag.off = [box.x - at.x, box.y - at.y];
			drag.ghost = ghost;
			drag.bar.classList.add('lifted');
			grid.classList.add('dragging');
			document.addEventListener('touchmove', blockScroll, { passive: false });
			document.addEventListener('keydown', escape);
			handlers.onLive(true);
			navigator.vibrate?.(10);
			follow(drag.x, drag.y);
		};

		/** Lets go; `drop` says whether the session moves to the new day. */
		function end(drop: boolean) {
			const current = drag;
			if (!current) return;
			drag = null;
			clearTimeout(current.timer);
			if (!current.live) return;
			swallow = true;
			setTimeout(() => (swallow = false), 50);
			current.ghost?.remove();
			current.bar.classList.remove('lifted');
			grid.classList.remove('dragging');
			current.over?.classList.remove('over');
			document.removeEventListener('touchmove', blockScroll);
			document.removeEventListener('keydown', escape);
			try {
				current.bar.releasePointerCapture(current.pointerId);
			} catch {
				// The pointer is already up; there is nothing to release.
			}
			handlers.onLive(false);
			if (drop && current.over?.dataset.day) handlers.onDrop(current.id, current.over.dataset.day);
		}

		/** Called when a finger or mouse button goes down on a session. */
		const down = (event: PointerEvent) => {
			if (drag || event.button) return;
			// A glide transition owns the input while it runs; a drag started now would
			// measure a page that is still moving.
			if (handlers.canStart && !handlers.canStart()) return;
			const bar = (event.target as HTMLElement | null)?.closest<HTMLElement>('.bar[data-drag]');
			if (!bar?.dataset.drag) return;
			drag = {
				bar,
				id: bar.dataset.drag,
				pointerId: event.pointerId,
				x: event.clientX,
				y: event.clientY,
				touch: event.pointerType === 'touch',
				timer: undefined,
				live: false,
				ghost: null,
				off: [0, 0],
				over: null
			};
			// Capture from the start: every move and up reaches the grid, even outside it.
			try {
				bar.setPointerCapture(event.pointerId);
			} catch {
				// A pointer that is already gone needs no capture.
			}
			if (drag.touch) drag.timer = setTimeout(() => begin(), HOLD_MS);
		};

		/** Called while the finger or mouse moves. */
		const move = (event: PointerEvent) => {
			if (!drag || event.pointerId !== drag.pointerId) return;
			const far = Math.hypot(event.clientX - drag.x, event.clientY - drag.y) > PULL_PX;
			if (!drag.live && far) {
				if (drag.touch) {
					// A finger that moves before the hold scrolls; the drag never begins.
					clearTimeout(drag.timer);
					drag = null;
					return;
				}
				begin();
			}
			if (drag?.live) follow(event.clientX, event.clientY);
		};

		/** Called when it is let go: the session is dropped. */
		const up = (event: PointerEvent) => {
			if (drag && event.pointerId === drag.pointerId) end(true);
		};
		/** Called when the browser takes over, for example to scroll: nothing moves. */
		const cancel = (event: PointerEvent) => {
			if (drag && event.pointerId === drag.pointerId) end(false);
		};
		/** Swallows the click that comes right after a drag. */
		const click = (event: MouseEvent) => {
			if (!swallow) return;
			swallow = false;
			event.stopPropagation();
			event.preventDefault();
		};
		/** Keeps the browser's menu closed during a drag. */
		const menu = (event: Event) => {
			if (drag) event.preventDefault();
		};

		grid.addEventListener('pointerdown', down);
		grid.addEventListener('pointermove', move);
		grid.addEventListener('pointerup', up);
		grid.addEventListener('pointercancel', cancel);
		grid.addEventListener('click', click, true);
		grid.addEventListener('contextmenu', menu);
		grid.addEventListener('dragstart', menu);
		return () => {
			end(false);
			grid.removeEventListener('pointerdown', down);
			grid.removeEventListener('pointermove', move);
			grid.removeEventListener('pointerup', up);
			grid.removeEventListener('pointercancel', cancel);
			grid.removeEventListener('click', click, true);
			grid.removeEventListener('contextmenu', menu);
			grid.removeEventListener('dragstart', menu);
		};
	};
}
