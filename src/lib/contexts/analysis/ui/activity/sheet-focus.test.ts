// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import { SheetFocus } from './sheet-focus.svelte';

const climb = { id: 'c', name: 'Mur du Loup', span: { from: 100, to: 200 } };

it('keeps the cursor on the activity and lets go of it', () => {
	const focus = new SheetFocus(() => 600);
	focus.point(-5);
	expect(focus.cursor).toBe(0);
	focus.point(9999);
	expect(focus.cursor).toBe(599);
	focus.point(null);
	expect(focus.cursor).toBeNull();
});

it('selects a named part and lets go when it is chosen again', () => {
	const focus = new SheetFocus(() => 600);
	focus.toggle(climb);
	expect(focus.range).toEqual({ from: 100, to: 200 });
	expect(focus.picked).toEqual({ id: 'c', name: 'Mur du Loup' });
	focus.toggle(climb);
	expect([focus.range, focus.picked]).toEqual([null, null]);
});

it('cannot select a part that kept no time', () => {
	const focus = new SheetFocus(() => 600);
	focus.toggle(climb);
	focus.toggle({ id: 'x', name: 'Interval 1', span: null });
	expect(focus.range).toBeNull();
});

it('orders and clips a dragged span; the whole activity is no selection', () => {
	const focus = new SheetFocus(() => 600);
	focus.select(300, 50);
	expect(focus.range).toEqual({ from: 50, to: 300 });
	expect(focus.picked).toBeNull();
	focus.select(-20, 900);
	expect(focus.range).toBeNull();
});

it('selects from the keyboard with two marks and then reads the span', () => {
	const focus = new SheetFocus(() => 600);
	focus.point(200);
	focus.markHere();
	expect([focus.mark, focus.range]).toEqual([200, null]);
	focus.point(120);
	focus.markHere();
	expect(focus.range).toEqual({ from: 120, to: 201 });
	expect([focus.mark, focus.cursor]).toEqual([null, null]);
	focus.markHere();
	focus.clear();
	expect([focus.mark, focus.range]).toEqual([null, null]);
});
