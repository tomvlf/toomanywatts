// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import { pressEdges } from './press-edges';

it('publishes a press once, when the button goes down', () => {
	const edges = pressEdges();
	expect(edges([{ id: 0x01, state: 1 }])).toEqual([{ button: 0x01, value: 1 }]);
	expect(edges([{ id: 0x01, state: 1 }])).toEqual([]);
	expect(edges([{ id: 0x01, state: 0 }])).toEqual([]);
	expect(edges([{ id: 0x01, state: 1 }])).toEqual([{ button: 0x01, value: 1 }]);
});

it('keeps buttons apart within one message', () => {
	const edges = pressEdges();
	expect(
		edges([
			{ id: 0x01, state: 1 },
			{ id: 0x30, state: 1 },
			{ id: 0x02, state: 0 }
		])
	).toEqual([
		{ button: 0x01, value: 1 },
		{ button: 0x30, value: 1 }
	]);
});

it('publishes every new Gear Set gear, 1-based, and ignores analog values on other buttons', () => {
	const edges = pressEdges();
	// 0x02 is gear 1 and 0x0d gear 12; 0x01 means no change.
	expect(edges([{ id: 0x03, state: 0x02 }])).toEqual([{ button: 0x03, value: 1 }]);
	expect(edges([{ id: 0x03, state: 0x0d }])).toEqual([{ button: 0x03, value: 12 }]);
	expect(edges([{ id: 0x03, state: 0x0d }])).toEqual([]);
	expect(edges([{ id: 0x03, state: 0x01 }])).toEqual([]);
	expect(edges([{ id: 0x01, state: 200 }])).toEqual([]);
});
