// SPDX-License-Identifier: Apache-2.0
// The round worlds on the record when the workout is a row: a mountain lake for a workout, a room with
// the rowing machine, and a river outside. A swim is not recorded on a phone, so it has no world here.
// Load with home/app/train.js, whose helpers it uses. Each world goes to TRAIN.arm as `world`.
// Copied from docs/prototypes/home/../water/train.js by proposals/your-rider-in-the-whole-app/port.mjs.
import { D } from './draw.js';
import { F } from './figures.js';
import { P } from './places.js';
import { TRAIN } from './train.js';
import { W } from './swimmers.js';
import { WATERS } from './waters.js';
export const WATERTRAIN = (() => {
	const { fill, line, n } = D;
	const { range, trees, cloud, poplars } = P;
	const { dot, ring } = F;
	/** TRAIN's helpers, asked while drawing, so the order of the files does not matter. */
	const stand = (...where) => TRAIN.parts.stand(...where);
	/** Reuse the training world's hill helper for layered water and banks. */
	const hills = (...shape) => TRAIN.parts.hills(...shape);
	/** You in the boat, `deg` degrees from the top of the world. */
	const boat = (deg, r, s, pose) =>
		stand(
			deg,
			r,
			0.15 * s,
			`<g transform="translate(-58 -18)">${W.rower(pose, 'man', { long: 300 })}</g>`
		);
	/** A ring of water with small waves and glints, from the button out to r. */
	const water = (r, s, far, near, shine) =>
		hills(r, 1.6 * s, 22, 5, far) +
		hills(r - 3.4 * s, 1.3 * s, 17, 9, near) +
		range(18, (i) =>
			stand(
				i * 20 + (i % 3) * 5,
				r - (2.4 + (i % 3) * 2.2) * s,
				s,
				line(`M${-2.4 - (i % 2)} 0h${4.8 + (i % 2) * 2}`, shine, 0.9)
			)
		).join('');
	/** A fir on the far shore. */
	const fir = (high, dark, light) =>
		fill(`M${n(-high * 0.24)} 0L0 ${n(-high)}L${n(high * 0.24)} 0z`, dark) +
		fill(`M0 ${n(-high)}L${n(high * 0.24)} 0H${n(high * 0.03)}z`, light);
	/** A mountain with snow, in the color of the lake. */
	const peak =
		fill('M-14 1L-4 -20L0 -25L4 -19L14 1z', '#8b7fce') +
		fill('M0 -25L4 -19L14 1H2L-2 -10z', '#5f56a8') +
		fill('M-4 -20L0 -25L4 -19L2 -15L0 -18L-3 -14z', '#ffece4');
	/** Draw a tiny course buoy with a highlight for a round training world. */
	const buoy = (color) =>
		dot([0, -0.6], 2.1, color) + dot([-0.7, -1.3], 0.6, '#fff', 'opacity=".8"');
	return {
		lake: (r, edge, s) =>
			dot([0, 0], edge, '#a9c0fa') +
			stand(-50, r + 20 * s, 1, dot([0, 0], 6 * s, '#fff3e4')) +
			[-112, -82, 56, 90, 126, 166, 206, 238]
				.map((a, i) => stand(a, r - 1, (0.84 + (i % 3) * 0.17) * s, peak))
				.join('') +
			range(30, (i) => {
				const a = 34 + i * 10.4;
				return stand(a, r, s, fir(6 + ((i * 7) % 5), '#27386f', '#3a4f92'));
			}).join('') +
			water(r, s, '#4a78cc', '#2f5db4', '#cfdcff') +
			[-34, 30, 52, 110, 150, 196, 250, 284]
				.map((a, i) => stand(a, r - 1 * s, s, buoy(i % 3 ? '#ffe9a8' : '#ff5d47')))
				.join('') +
			boat(4, r - 0.4 * s, s, 'drive'),
		machine: (r, edge, s) =>
			// The same room as for a ride, with the machine in it.
			TRAIN.parts.room(
				r,
				edge,
				s,
				stand(
					6,
					r + 0.2 * s,
					0.15 * s,
					`<g transform="translate(-50 -26)">${W.machine('drive', 'man')}</g>`
				)
			),
		river: (r, edge, s) =>
			dot([0, 0], edge, '#bfe6c4') +
			stand(-58, r + 20 * s, 1, dot([0, 0], 6 * s, '#fffdea')) +
			[
				[-32, 21],
				[70, 22],
				[150, 21],
				[228, 22]
			]
				.map(([a, up]) => stand(a, r + up * s, 0.4 * s, cloud(-20, 0, 1, '#fffef2', '#dcefcf')))
				.join('') +
			hills(r, 7 * s, 10, 7, '#a5d396') +
			hills(r, 3.4 * s, 9, 3, '#74bd6c') +
			stand(-92, r + 1.6 * s, 0.34 * s, WATERS.boathouse('#b9533f', '#3b2320', '#7a2f2b')) +
			stand(104, r + 1.6 * s, 0.38 * s, P.mill('#b5673f', '#5b3424', '#fff6e2')) +
			stand(188, r + 1.4 * s, 0.4 * s, P.village('#fff6e2', '#8a6a5a', '#c9503c')) +
			[-44, 46, 140, 232]
				.map((a, i) =>
					stand(
						a,
						r + 0.6 * s,
						0.16 * s,
						WATERS.willow(118, i % 2 ? -0.5 : 0.5, '#3f8d5c', '#5dab68', '#8fcb7c', '#6b5040')
					)
				)
				.join('') +
			[62, 68, 74, 156, 162, 210, 216]
				.map((a, i) =>
					stand(a, r + 1 * s, s, poplars([[0, 0, 12 + (i % 3) * 2.4]], '#3f8d5c', '#6fb87a'))
				)
				.join('') +
			[-122, 124, 252]
				.map((a) =>
					stand(a, r + 1 * s, 0.46 * s, trees([[0, 0, 26]], '#3f8d5c', '#6fb87a', '#6b4a2c'))
				)
				.join('') +
			water(r, s, '#67bfb4', '#45a39f', '#eafff2') +
			[-24, 86, 176].map((a) => stand(a, r - 1.4 * s, 0.32 * s, WATERS.swan())).join('') +
			ring([0, 0], r + 0.4 * s, 0.5 * s, '#eafff2', 'opacity=".5"') +
			boat(6, r - 0.4 * s, s, 'finish')
	};
})();
