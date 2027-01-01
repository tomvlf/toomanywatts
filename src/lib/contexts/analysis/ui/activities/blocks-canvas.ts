// SPDX-License-Identifier: Apache-2.0
import type { Block, Unit } from '../../application/queries/activity-calendar';

/**
 * The blocks as they are on the canvas, also halfway between two periods. Blending is pure;
 * only `paint` touches the canvas.
 */
export type Drawn = Block & Readonly<{ alpha: number }>;

/** How long blocks take to move to another period, in ms. */
export const MOVE_MS = 400;

/** Fast at first, then settling. */
const settle = (t: number) => 1 - (1 - t) ** 4;

/**
 * What to draw at `t` (0 to 1) on the way from one picture to the next. A block in both moves;
 * a new one fades in where it belongs and an old one fades out where it was, in half the time.
 */
export function blend(from: readonly Drawn[], to: readonly Block[], t: number): Drawn[] {
	if (t >= 1) return to.map((block) => ({ ...block, alpha: 1 }));
	const before = new Map(from.map((block) => [block.id, block]));
	const part = settle(t);
	const fade = Math.min(1, t * 2);
	const moved = to.map((block): Drawn => {
		const old = before.get(block.id);
		if (!old) return { ...block, alpha: fade };
		before.delete(block.id);
		/** A size on its way from the old block to the new one. */
		const mix = (key: 'left' | 'width' | 'bottom' | 'height') =>
			old[key] + (block[key] - old[key]) * part;
		return {
			...block,
			left: mix('left'),
			width: mix('width'),
			bottom: mix('bottom'),
			height: mix('height'),
			alpha: old.alpha + (1 - old.alpha) * fade
		};
	});
	const leaving = [...before.values()]
		.map((block) => ({ ...block, alpha: block.alpha * (1 - fade) }))
		.filter((block) => block.alpha > 0);
	return [...leaving, ...moved];
}

/** Any sport without a color of its own shares one. */
export type SportColor = 'ride' | 'run' | 'swim' | 'row' | 'other';
/** The color a sport is drawn in. */
export const sportColor = (sport: string): SportColor =>
	sport === 'ride' || sport === 'run' || sport === 'swim' || sport === 'row' ? sport : 'other';

/** How round the corners are, in pixels. */
const RADIUS: Readonly<Record<Unit, number>> = { week: 10, month: 3, year: 2 };
/** The space between two blocks, in pixels. */
const SPACE: Readonly<Record<Unit, number>> = { week: 2, month: 2, year: 1 };
/** Height of the outline of an activity without a measured time. */
const UNMEASURED = 4;

/** Draw all blocks standing on `floor`, `height` tall at most; one path per color. */
export function paint(
	pen: CanvasRenderingContext2D,
	blocks: readonly Drawn[],
	unit: Unit,
	/** The size of the drawing, and where its floor is, in pixels. */
	size: Readonly<{ width: number; height: number; floor: number }>,
	colors: Readonly<Record<SportColor, string>>
) {
	const paths = new Map<string, Drawn[]>();
	for (const block of blocks) {
		const key = `${sportColor(block.sport)} ${block.unmeasured} ${block.alpha}`;
		const path = paths.get(key);
		if (path) path.push(block);
		else paths.set(key, [block]);
	}
	for (const path of paths.values()) {
		const { sport, unmeasured, alpha } = path[0];
		pen.globalAlpha = alpha;
		pen.beginPath();
		for (const block of path) {
			const x = block.left * size.width;
			const width = block.width * size.width;
			const base = size.floor - block.bottom * size.height;
			if (unmeasured) pen.rect(x + 0.75, base - UNMEASURED, width - 1.5, UNMEASURED - 1);
			else {
				const height = Math.max(1, block.height * size.height - SPACE[unit]);
				pen.roundRect(x, base - height, width, height, RADIUS[unit]);
			}
		}
		if (unmeasured) {
			pen.strokeStyle = colors[sportColor(sport)];
			pen.lineWidth = 1.5;
			pen.stroke();
		} else {
			pen.fillStyle = colors[sportColor(sport)];
			pen.fill();
		}
	}
	pen.globalAlpha = 1;
}
