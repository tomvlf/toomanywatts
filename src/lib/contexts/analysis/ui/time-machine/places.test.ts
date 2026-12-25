// SPDX-License-Identifier: Apache-2.0
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { Shape } from '$lib/ui/poster/shapes';
import { placesFor } from '../../application/queries/time-machine';
import { poster, POSTERS } from './places';

const css = readFileSync('src/routes/base.css', 'utf8');
const drawn = (id: string, w: number, h: number): Shape[] => {
	const { art, flag, fore } = poster(id, w, h);
	return [...art.flatMap(({ shapes }) => shapes), ...flag, ...fore];
};

it('has a poster for every place, and no others', () => {
	const ids = ['ride', 'run'].flatMap((sport) => placesFor(sport).map(({ id }) => id));
	expect([...POSTERS].sort()).toEqual(ids.sort());
});

describe.each(POSTERS)('%s', (id) => {
	it('uses each of its tokens, and only tokens that exist', () => {
		const used = new Set(
			drawn(id, 900, 700).flatMap(({ fill, stroke }) => [fill, stroke].filter(Boolean))
		);
		for (const paint of used) expect(css, `--poster-${paint}`).toContain(`--poster-${paint}:`);
		const own = Array.from(css.matchAll(new RegExp(`--poster-(${id}-[\\w-]+):`, 'g')), (m) => m[1]);
		// The page itself paints these: the sky, the words, the road and the strip under the picture.
		const page = ['sky-1', 'sky-2', 'ink', 'road', 'edge', 'front'].map((role) => `${id}-${role}`);
		expect(own.filter((paint) => !used.has(paint) && !page.includes(paint!))).toEqual([]);
	});
	it.each([
		[390, 300],
		[360, 170],
		[1100, 700]
	])('draws whole at %i x %i, with the road on the picture', (w, h) => {
		const { points, wide } = poster(id, w, h);
		expect(points).toHaveLength(601);
		// The road comes in from the left edge and stays inside.
		for (const [x, y] of points.slice(60)) {
			expect(x).toBeGreaterThan(0);
			expect(x).toBeLessThan(w);
			expect(y).toBeGreaterThan(0);
			expect(y).toBeLessThan(h);
			expect(wide(y)).toBeGreaterThan(0);
		}
		for (const shape of drawn(id, w, h)) expect(shape.d).not.toMatch(/NaN|Infinity|undefined/);
	});
});
