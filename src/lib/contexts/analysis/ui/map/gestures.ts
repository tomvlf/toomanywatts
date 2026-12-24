// SPDX-License-Identifier: Apache-2.0

/** What a hand, a wheel or a key asks of a canvas map, in CSS pixels of its element. */
export type MapMoves = Readonly<{
	pan(dx: number, dy: number): void;
	/** Zoom around a point; without one, around the middle. */
	zoom(factor: number, point?: Readonly<{ x: number; y: number }>): void;
}>;

/** One press of a button or key. */
export const ZOOM_STEP = 1.6;
const PAN_STEP = 60;

/**
 * One finger or the mouse pans, two fingers pinch, the wheel zooms under the pointer, arrows
 * pan and + and - zoom. Returns the function that stops listening.
 */
export function listenToMoves(node: HTMLElement, moves: MapMoves): () => void {
	const stop = new AbortController();
	const { signal } = stop;
	const fingers = new Map<number, { x: number; y: number }>();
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
		},
		{ signal }
	);
	node.addEventListener(
		'pointermove',
		(event) => {
			const before = fingers.get(event.pointerId);
			if (!before) return;
			const now = place(event);
			fingers.set(event.pointerId, now);
			const other = [...fingers].find(([id]) => id !== event.pointerId)?.[1];
			if (!other) return moves.pan(now.x - before.x, now.y - before.y);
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
		node.addEventListener(type, (event) => fingers.delete(event.pointerId), { signal });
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
			else return;
			event.preventDefault();
		},
		{ signal }
	);
	return () => stop.abort();
}
