// SPDX-License-Identifier: Apache-2.0
import { afterEach, describe, expect, it, vi } from 'vitest';
import { fakeOffscreen } from './canvas.fixture';
import { shelfPose, shelfWorld, type ShelfKind } from './shelf-worlds';
import { TURNTABLE } from './turntable.js';

afterEach(() => vi.unstubAllGlobals());

/** The records of a phone, a phone on its side and a wide page, with the play button. */
const RECORDS = [
	[326, 346, 35],
	[244, 200, 20],
	[700, 640, 44]
] as const;
const KINDS: readonly ShelfKind[] = ['workout', 'course', 'free', 'outside'];
const picture = { width: 720, height: 544 } as ImageBitmap;

it('gives every record its own world, and puts you in it on the right machine', () => {
	const shelf = (sport: string) =>
		KINDS.map((kind) => {
			const world = shelfWorld(sport, kind);
			return `${world} ${shelfPose(sport, world)}`;
		});
	expect(shelf('ride')).toEqual(['hills climb', 'hills climb', 'room steady', 'outside steady']);
	expect(shelf('run')).toEqual(['hills run', 'hills run', 'room run', 'outside run']);
	expect(shelf('row')).toEqual(['lake row', 'lake row', 'room machine', 'river row']);
});

describe.each(RECORDS)('a record of %i by %i', (w, h, button) => {
	it('paints the turntable and every label in the size of the page', () => {
		const size = [Math.round(w * 0.5), Math.round((h + 2 * TURNTABLE.SPARE) * 0.5)];
		fakeOffscreen();
		const deck = TURNTABLE.deck({ w, h, q: 0.5 });
		expect([deck.width, deck.height]).toEqual(size);
		for (const sport of ['ride', 'run', 'row'])
			for (const kind of KINDS)
				for (const you of [picture, null]) {
					const world = shelfWorld(sport, kind);
					const pose = shelfPose(sport, world);
					fakeOffscreen();
					const over = TURNTABLE.over({ w, h, q: 0.5, button, world, pose }, you);
					expect([over.width, over.height]).toEqual(size);
				}
	});
});
