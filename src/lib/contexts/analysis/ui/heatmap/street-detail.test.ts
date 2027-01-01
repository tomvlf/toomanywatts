// SPDX-License-Identifier: Apache-2.0
import { expect, it, vi } from 'vitest';
import { err, ok, type Result } from '$lib/shared-kernel/types';
import type { StoredHeatmapDetail } from '../../application/dto';
import { zoomScale, type MapView } from '../map/viewport';
import { streetDetail } from './street-detail';

const SIDE = 2048;
const size = { width: 400, height: 400 };
/** Zoomed in on the middle of a piece; a piece is 4096 pixels wide here. */
const street = (column: number, row = 100): MapView => ({
	x: (column + 0.5) / SIDE,
	y: (row + 0.5) / SIDE,
	scale: zoomScale(15)
});
const key = (column: number, row = 100) => column * SIDE + row;

function setup(pieces: number[]) {
	const open: { piece: number; answer: (found: Result<StoredHeatmapDetail | null>) => void }[] = [];
	const give = vi.fn();
	const fail = vi.fn();
	const detail = streetDetail({
		pieces,
		read: (piece) => new Promise((answer) => open.push({ piece, answer })),
		give,
		fail
	});
	const answer = async (found: Result<StoredHeatmapDetail | null>) => {
		open.at(-1)!.answer(found);
		await Promise.resolve();
		await Promise.resolve();
	};
	return { detail, open, give, fail, answer, asked: () => open.map(({ piece }) => piece) };
}
const row = (piece: number) => ({ piece }) as StoredHeatmapDetail;

it('reads nothing while zoomed out, and nothing where no road is', () => {
	const s = setup([key(5)]);
	s.detail.want({ ...street(5), scale: zoomScale(12) }, size);
	s.detail.want(street(9), size);
	expect(s.asked()).toEqual([]);
});

it('reads each piece once, one at a time, and drops those the map left before their turn', async () => {
	const s = setup([key(5), key(6), key(8)]);
	// On the border of 5 and 6: both are in view.
	s.detail.want({ ...street(5), x: 5.95 / SIDE }, size);
	expect(s.asked()).toEqual([key(5)]);
	s.detail.want(street(8), size);
	expect(s.asked()).toEqual([key(5)]);
	await s.answer(ok(row(key(5))));
	expect(s.give).toHaveBeenCalledWith(row(key(5)));
	expect(s.asked()).toEqual([key(5), key(8)]);
	await s.answer(ok(row(key(8))));
	s.detail.want(street(5), size);
	expect(s.asked()).toHaveLength(2);
});

it('keeps the coarse lines when a newer overview took the detail away', async () => {
	const s = setup([key(5)]);
	s.detail.want(street(5), size);
	await s.answer(ok(null));
	expect(s.give).not.toHaveBeenCalled();
	expect(s.fail).not.toHaveBeenCalled();
});

it('reports a failed read once and stops asking', async () => {
	const s = setup([key(5), key(6)]);
	s.detail.want({ ...street(5), x: 5.95 / SIDE }, size);
	await s.answer(err('no storage'));
	expect(s.fail).toHaveBeenCalledExactlyOnceWith('no storage');
	s.detail.want(street(6), size);
	expect(s.asked()).toHaveLength(1);
});

it('hands nothing over after it was closed', async () => {
	const s = setup([key(5), key(6)]);
	s.detail.want({ ...street(5), x: 5.95 / SIDE }, size);
	s.detail.close();
	await s.answer(ok(row(key(5))));
	expect(s.give).not.toHaveBeenCalled();
	expect(s.asked()).toHaveLength(1);
});

it('reports a read that throws instead of waiting for it for ever', async () => {
	const fail = vi.fn();
	const detail = streetDetail({
		pieces: [key(5)],
		read: () => Promise.reject(new Error('closed')),
		give: vi.fn(),
		fail
	});
	detail.want(street(5), size);
	await vi.waitFor(() => expect(fail).toHaveBeenCalledExactlyOnceWith('closed'));
});
