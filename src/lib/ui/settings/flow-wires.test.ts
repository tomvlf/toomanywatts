// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import { flowWires, type Box, type Side } from './flow-wires';

const box = (left: number, top: number, width: number, height: number): Box => ({
	left,
	top,
	right: left + width,
	bottom: top + height
});
const side = (column: Box, ...nodes: [Box, boolean][]): Side => ({
	column,
	nodes: nodes.map(([b, on]) => ({ box: b, on }))
});

it('draws one curve per card and spreads the ends along the panel', () => {
	const here = box(300, 0, 200, 300);
	const wires = flowWires(
		here,
		side(box(0, 0, 200, 300), [box(0, 0, 200, 80), true], [box(0, 100, 200, 80), false]),
		side(box(600, 0, 200, 300), [box(600, 0, 200, 80), true])
	);
	expect(wires).toEqual([
		// Incoming lines end on the panel, a third and two thirds down.
		{ d: 'M200 40C250 40 250 100 300 100', x: 300, y: 100, on: true },
		{ d: 'M200 140C250 140 250 200 300 200', x: 300, y: 200, on: false },
		// Outgoing lines end on the card.
		{ d: 'M600 40C550 40 550 150 500 150', x: 600, y: 40, on: true }
	]);
});

it('draws one vertical line per side when the blocks are stacked', () => {
	const wires = flowWires(
		box(0, 200, 300, 400),
		side(box(0, 0, 300, 160), [box(0, 0, 300, 80), false], [box(0, 80, 300, 80), true]),
		side(box(0, 640, 300, 100), [box(0, 640, 300, 80), false])
	);
	expect(wires).toEqual([
		{ d: 'M150 166V194', x: 150, y: 194, on: true },
		{ d: 'M150 606V634', x: 150, y: 634, on: false }
	]);
});
