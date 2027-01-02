// SPDX-License-Identifier: Apache-2.0
import { expect, it, vi } from 'vitest';
import { keptLands } from './kept-lands';

/** A landscape of one layer that tells when its memory is given back. */
const land = () => {
	const close = vi.fn();
	return { close, paint: vi.fn(async () => [{ close } as unknown as ImageBitmap]) };
};
/** Lets the answers that are on their way arrive. */
const arrive = () => new Promise((done) => setTimeout(done));

it('paints a landscape once and keeps only the last ones', async () => {
	const lands = keptLands(2);
	const [a, b, c] = [land(), land(), land()];
	await lands.get('a', a.paint);
	await lands.get('a', a.paint);
	expect(a.paint).toHaveBeenCalledOnce();
	await lands.get('b', b.paint);
	// Asked for again, so it is newer than the other one.
	await lands.get('a', a.paint);
	await lands.get('c', c.paint);
	await arrive();
	expect([a, b, c].map(({ close }) => close.mock.calls.length)).toEqual([0, 1, 0]);
	lands.clear();
	await arrive();
	expect([a, b, c].map(({ close }) => close.mock.calls.length)).toEqual([1, 1, 1]);
});

it('never takes the landscape away that is on the canvas', async () => {
	const lands = keptLands(1);
	const [a, b, c] = [land(), land(), land()];
	await lands.get('a', a.paint);
	lands.show('a');
	await lands.get('b', b.paint);
	await lands.get('c', c.paint);
	await arrive();
	expect([a, b, c].map(({ close }) => close.mock.calls.length)).toEqual([0, 1, 0]);
});

it('tries a landscape again that failed', async () => {
	const lands = keptLands(2);
	await expect(lands.get('a', () => Promise.reject(new Error('no')))).rejects.toThrow('no');
	const again = land();
	await lands.get('a', again.paint);
	expect(again.paint).toHaveBeenCalledOnce();
});
