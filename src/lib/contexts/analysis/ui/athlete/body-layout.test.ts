// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import { figureBox, labelAnchors, placeLabels, type LabelField } from './body-layout';

/** The longest texts: "Threshold pace" with its mark, at 200% text size. */
const long = (field: LabelField) => ({
	width: field === 'main' ? 210 : 180,
	height: 84
});
const sizes = (width = 180, height = 60) =>
	Object.fromEntries(
		(['hr', 'main', 'kg'] as const).map((field) => [field, { width, height }])
	) as Record<LabelField, { width: number; height: number }>;

it('places the figure: half height on a phone, 80% when wide', () => {
	const phone = figureBox(390, 600);
	expect(phone.wide).toBe(false);
	expect(phone.high).toBe(420);
	const wide = figureBox(1392, 850);
	expect(wide.wide).toBe(true);
	expect(wide.high).toBeCloseTo(850 * 0.8, 5);
});

it('keeps the three labels in document order: heart, legs, weight', () => {
	expect(labelAnchors(false).map((anchor) => anchor.field)).toEqual(['hr', 'main', 'kg']);
	expect(labelAnchors(true)[0]!.y).toBe(100);
	expect(labelAnchors(false)[0]!.y).toBe(176);
});

it('keeps every label inside the picture at 320px with the longest texts', () => {
	for (const [w, h] of [
		[320, 480],
		[360, 640],
		[390, 844],
		[1000, 700]
	] as const) {
		const placed = placeLabels(w, h, {
			hr: long('hr'),
			main: long('main'),
			kg: long('kg')
		});
		for (const label of placed) {
			const size = long(label.field);
			expect(label.left).toBeGreaterThanOrEqual(0);
			expect(label.left + size.width).toBeLessThanOrEqual(w);
			expect(label.top).toBeGreaterThanOrEqual(0);
			expect(label.top + size.height).toBeLessThanOrEqual(h);
		}
		// At least 8px apart, top to bottom.
		const order = [...placed].sort((a, b) => a.top - b.top);
		for (let i = 1; i < order.length; i++) {
			const previous = order[i - 1]!;
			expect(order[i]!.top - (previous.top + long(previous.field).height)).toBeGreaterThanOrEqual(
				8
			);
		}
	}
});

it('keeps labels apart at 200% text size on a small phone', () => {
	const placed = placeLabels(320, 480, sizes(200, 84));
	const order = [...placed].sort((a, b) => a.top - b.top);
	for (let i = 1; i < order.length; i++) {
		expect(order[i]!.top - (order[i - 1]!.top + 84)).toBeGreaterThanOrEqual(8);
	}
	for (const label of placed) {
		expect(label.left).toBeGreaterThanOrEqual(0);
		expect(label.left + 200).toBeLessThanOrEqual(320);
		expect(label.top + 84).toBeLessThanOrEqual(480);
	}
});

it('joins each label to its body point with a lead line', () => {
	const placed = placeLabels(390, 844, sizes());
	expect(placed).toHaveLength(3);
	for (const label of placed) {
		const [[fromX, fromY], [, toY]] = label.line;
		expect(fromX).toBeGreaterThan(0);
		expect(fromY).toBeGreaterThan(0);
		expect(toY).toBeCloseTo(label.top + 30, 5);
	}
});

it('starts the labels below the words when they are given', () => {
	for (const label of placeLabels(390, 541, sizes(250, 118), 200)) {
		expect(label.top).toBeGreaterThanOrEqual(200);
	}
});

it('never overlaps tall labels, at 200% text size on a phone', () => {
	// Three labels as tall as they render at 200% text, in a phone picture.
	const placed = placeLabels(390, 541, sizes(250, 118), 160);
	const order = [...placed].sort((a, b) => a.top - b.top);
	for (let i = 1; i < order.length; i++) {
		expect(order[i]!.top - (order[i - 1]!.top + 118)).toBeGreaterThanOrEqual(8);
	}
	for (const label of placed) {
		expect(label.top).toBeGreaterThanOrEqual(160);
		expect(label.top + 118).toBeLessThanOrEqual(541);
	}
});
