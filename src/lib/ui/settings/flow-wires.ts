// SPDX-License-Identifier: Apache-2.0
/**
 * @file Works out where the lines on the Settings map go.
 */

/** The edges of one element, measured from the top left corner of the map. */
export type Box = Readonly<{ left: number; right: number; top: number; bottom: number }>;
/** One side of the map: its column, and a card per source or destination, top to bottom. */
export type Side = Readonly<{
	/** The edges of the whole side. */
	column: Box;
	/** The cards, and whether data may flow to each. */
	nodes: readonly Readonly<{ box: Box; on: boolean }>[];
}>;
/** One line to draw, with the dot at the end the data arrives. */
export type Wire = Readonly<{ d: string; x: number; y: number; on: boolean }>;

/** Space between a vertical line and the blocks it joins (px). */
const GAP = 6;
/** The height of a block's middle. */
const middle = (box: Box) => (box.top + box.bottom) / 2;

/** Stacked on a phone: one vertical line for the whole side, on when any of its cards is. */
function trunk(from: Box, to: Box, nodes: Side['nodes']): Wire {
	const x = (from.left + from.right) / 2;
	const y = to.top - GAP;
	return { d: `M${x} ${from.bottom + GAP}V${y}`, x, y, on: nodes.some((node) => node.on) };
}

/**
 * The lines between the cards and the panel of what stays on the device. Side by side, every
 * card gets its own curve and the ends spread evenly along the panel; stacked, each side gets
 * one line. It works from measured boxes only, so the lines fit any width.
 */
export function flowWires(here: Box, incoming: Side, outgoing: Side): Wire[] {
	if (incoming.column.right > here.left)
		return [
			trunk(incoming.column, here, incoming.nodes),
			trunk(here, outgoing.column, outgoing.nodes)
		];
	/** The lines between the cards of one side and the middle. */
	const curves = (side: Side, into: boolean) =>
		side.nodes.map(({ box, on }, index): Wire => {
			const card = { x: into ? box.right : box.left, y: middle(box) };
			const panel = {
				x: into ? here.left : here.right,
				y: here.top + ((here.bottom - here.top) * (index + 1)) / (side.nodes.length + 1)
			};
			const bend = (card.x + panel.x) / 2;
			const end = into ? panel : card;
			return {
				d: `M${card.x} ${card.y}C${bend} ${card.y} ${bend} ${panel.y} ${panel.x} ${panel.y}`,
				...end,
				on
			};
		});
	return [...curves(incoming, true), ...curves(outgoing, false)];
}
