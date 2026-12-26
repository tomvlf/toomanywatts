// SPDX-License-Identifier: Apache-2.0
/**
 * @file Turns fingers, the mouse and keys into movements of a map.
 */

/** What a hand, a wheel or a key asks of a canvas map, in CSS pixels of its element. */
export type MapMoves = Readonly<{
	/** Move the map. */
	pan(dx: number, dy: number): void;
	/** Zoom around a point; without one, around the middle. */
	zoom(factor: number, point?: Readonly<{ x: number; y: number }>): void;
	/** A press that did not move; without a point (Enter), at the middle. */
	tap?(point?: Readonly<{ x: number; y: number }>): void;
}>;

/** One press of a button or key. */
export const ZOOM_STEP = 1.6;
/** How far an arrow key moves the map, in pixels. */
const PAN_STEP = 60;
/** A finger that moved less than this pressed; one that rested longer meant something else. */
const PRESS_PX = 6;
/** A press may last this long, in milliseconds. */
const PRESS_MS = 600;

/**
 * One finger or the mouse pans, two fingers pinch, the wheel zooms under the pointer, arrows
 * pan and + and - zoom. A press that stays in place, or Enter, taps. Returns the function that stops listening.
 */
export function listenToMoves(node: HTMLElement, moves: MapMoves): () => void {
	const stop = new AbortController();
	const { signal } = stop;
	const fingers = new Map<number, { x: number; y: number }>();
	/** Where and when a single finger went down, until it moves or a second one joins. */
	let press: { x: number; y: number; at: number } | null = null;
	/** Where on the map a finger or mouse is. */
	const place = (event: MouseEvent) => {
		const box = node.getBoundingClientRect();
		return { x: event.clientX - box.left, y: event.clientY - box.top };
	};
	node.addEventListener(
		'pointerdown',
		(event) => {
			if (event.button !== 0) return;
			node.setPointerCapture(event.pointerId);
			fingers.set(event.pointerId, place(event));
			press = fingers.size === 1 ? { ...place(event), at: event.timeStamp } : null;
		},
		{ signal }
	);
	node.addEventListener(
		'pointermove',
		(event) => {
			const before = fingers.get(event.pointerId);
			if (!before) return;
			const now = place(event);
			if (press && Math.hypot(now.x - press.x, now.y - press.y) < PRESS_PX) return;
			press = null;
			fingers.set(event.pointerId, now);
			const other = [...fingers].find(([id]) => id !== event.pointerId)?.[1];
			if (!other) return moves.pan(now.x - before.x, now.y - before.y);
			/** The distance between two fingers, at least 1. */
			const apart = (at: { x: number; y: number }) =>
				Math.max(1, Math.hypot(at.x - other.x, at.y - other.y));
			moves.zoom(apart(now) / apart(before), {
				x: (now.x + other.x) / 2,
				y: (now.y + other.y) / 2
			});
			moves.pan((now.x - before.x) / 2, (now.y - before.y) / 2);
		},
		{ signal }
	);
	for (const type of ['pointerup', 'pointercancel'] as const)
		node.addEventListener(
			type,
			(event) => {
				if (!fingers.delete(event.pointerId) || !press) return;
				const { x, y, at } = press;
				press = null;
				if (type === 'pointerup' && event.timeStamp - at < PRESS_MS) moves.tap?.({ x, y });
			},
			{ signal }
		);
	node.addEventListener(
		'wheel',
		(event) => {
			event.preventDefault();
			const turned = Math.max(-120, Math.min(120, event.deltaY));
			moves.zoom(Math.exp(-turned / 320), place(event));
		},
		{ passive: false, signal }
	);
	node.addEventListener(
		'keydown',
		(event) => {
			if (event.ctrlKey || event.metaKey || event.altKey) return;
			if (event.key === 'ArrowLeft') moves.pan(PAN_STEP, 0);
			else if (event.key === 'ArrowRight') moves.pan(-PAN_STEP, 0);
			else if (event.key === 'ArrowUp') moves.pan(0, PAN_STEP);
			else if (event.key === 'ArrowDown') moves.pan(0, -PAN_STEP);
			else if (event.key === '+' || event.key === '=') moves.zoom(ZOOM_STEP);
			else if (event.key === '-') moves.zoom(1 / ZOOM_STEP);
			else if (event.key === 'Enter' && moves.tap) moves.tap();
			else return;
			event.preventDefault();
		},
		{ signal }
	);
	return () => stop.abort();
}
