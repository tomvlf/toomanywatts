// SPDX-License-Identifier: Apache-2.0
// The figure's place in the picture and where the three labels stand, as pure geometry. The
// places come from the prototype's draw() in docs/prototypes/time-machine/a1-your-body.html;
// where a long value would make two labels touch, they move a little, keeping inside the picture
// and at least 8px apart.

/** The three labels: heart rate, main threshold and weight. */
export type LabelField = 'hr' | 'main' | 'kg';

/** One label's anchor on the figure, in the drawing's 200 by 440 coordinates. */
export type LabelAnchor = Readonly<{
	/** Which label it is. */
	field: LabelField;
	/** The body point the lead line starts from. */
	at: readonly [number, number];
	/** Which side of the figure the label stands on: right 1, left -1. */
	side: 1 | -1;
	/** The label's center height in the drawing. */
	y: number;
}>;

/** The three labels: heart, legs, weight, in document order. */
export const labelAnchors = (wide: boolean): readonly LabelAnchor[] => [
	{ field: 'hr', at: wide ? [130, 118] : [122, 134], side: 1, y: wide ? 100 : 176 },
	{ field: 'main', at: [66, 250], side: -1, y: 246 },
	{ field: 'kg', at: [150, 414], side: 1, y: 368 }
];

/** The figure's box in the picture, and the drawing-to-picture mapping. */
export type FigureBox = Readonly<{
	/** Whether the picture is wide. */
	wide: boolean;
	/** The figure's height in the picture and its scale. */
	high: number;
	/** How many pixels one step of the drawing is. */
	z: number;
	/** The middle of the figure, from the left. */
	cx: number;
	/** The top of the figure. */
	top: number;
	/** Drawing x to picture x. */
	x(value: number): number;
	/** Drawing y to picture y. */
	y(value: number): number;
}>;

/** The figure's box for a picture of `w` by `h`: 80% of the height when wide, else at most 420. */
export function figureBox(w: number, h: number): FigureBox {
	const wide = w > 700;
	const high = wide ? h * 0.8 : Math.min(h - 100, 420);
	const z = high / 440;
	const cx = w * (wide ? 0.54 : 0.5);
	const top = h - high - (wide ? 24 : 10);
	return {
		wide,
		high,
		z,
		cx,
		top,
		x: (value) => cx + (value - 100) * z,
		y: (value) => top + value * z
	};
}

/** The size of a label, in pixels. */
export type LabelSize = Readonly<{ width: number; height: number }>;

/** A label with its place. */
export type PlacedLabel = Readonly<{
	/** Which label it is. */
	field: LabelField;
	/** Pixels from the left. */
	left: number;
	/** Pixels from the top. */
	top: number;
	/** The lead line: from the body point to the label's near edge, at its center height. */
	line: readonly [readonly [number, number], readonly [number, number]];
}>;

/** The least vertical space between two labels. */
const GAP = 8;
/** The least distance from the picture's edge on a phone. */
const EDGE = 12;

/**
 * Where the three labels stand for a picture of `w` by `h`, given each label's size and the
 * height of the words above them (`minTop`). Stacked in anchor order, each at its place or
 * below the previous one, so no two ever touch; when the stack would leave the picture it
 * shifts up as a whole. Labels that cannot fit at all stay inside the picture.
 */
export function placeLabels(
	w: number,
	h: number,
	sizes: Readonly<Record<LabelField, LabelSize>>,
	minTop = 0
): PlacedLabel[] {
	const box = figureBox(w, h);
	const edge = box.wide ? 24 : EDGE;
	const gap = box.wide ? 90 : 0;
	const placed = labelAnchors(box.wide).map((anchor) => {
		const size = sizes[anchor.field];
		const left =
			anchor.side > 0
				? Math.min(w - size.width - edge, box.x(150) + gap)
				: Math.max(edge, box.x(50) - gap - size.width);
		const mid = Math.min(box.y(anchor.y), h - size.height / 2 - 10);
		return {
			anchor,
			size,
			left: Math.min(Math.max(edge, left), w - size.width - edge),
			top: Math.min(Math.max(minTop, mid - size.height / 2), h - size.height)
		};
	});
	// Push each label below the previous one, then shift the whole stack up if it overflows.
	const order = [...placed].sort((a, b) => a.top - b.top);
	for (let i = 1; i < order.length; i++) {
		const [previous, current] = [order[i - 1]!, order[i]!];
		current.top = Math.max(current.top, previous.top + previous.size.height + GAP);
	}
	const last = order[order.length - 1]!;
	const overflow = last.top + last.size.height - h;
	if (overflow > 0) {
		const shift = Math.min(overflow, Math.max(0, order[0]!.top - minTop));
		for (const label of order) label.top -= shift;
	}
	// Still too tall to fit between the words and the bottom: spread them evenly, inside.
	if (last.top + last.size.height > h) {
		let top = minTop;
		for (const label of order) {
			label.top = Math.min(top, h - label.size.height);
			top = label.top + label.size.height + GAP;
		}
	}
	return placed.map(({ anchor, size, left, top }) => ({
		field: anchor.field,
		left,
		top,
		line: [
			[box.x(anchor.at[0]), box.y(anchor.at[1])],
			[anchor.side > 0 ? left : left + size.width, top + size.height / 2]
		] as const
	}));
}
