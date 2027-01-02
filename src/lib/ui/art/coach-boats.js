// SPDX-License-Identifier: Apache-2.0
// What floats on the open water, drawn from the art kit: each stands on y = 0, the water line.
import { D } from './draw.js';
import { F } from './figures.js';

const { fill, line } = D;
const { dot, inside } = F;

/** A dinghy with two sails and somebody at the helm; about 90 wide and 120 high. */
const sailboat = (hull, hullDark, main, mainDark, jib, shirt) => {
	const big = 'M3 -112C22 -84 36 -50 40 -18C28 -14 14 -14 3 -16z';
	const body = 'M-42 -13C-20 -9 24 -9 46 -14C43 -3 36 3 26 4H-22C-33 3 -39 -4 -42 -13z';
	return (
		fill(big, main) +
		inside(
			big,
			fill('M3 -112C12 -84 16 -50 14 -12H-4V-112z', mainDark) +
				fill('M-4 -46C14 -41 30 -41 46 -46V-35C30 -30 14 -30 -4 -35z', hull)
		) +
		fill('M-3 -100C-16 -74 -28 -46 -36 -19C-24 -15 -12 -15 -3 -17z', jib) +
		line('M0 -116V-10', '#6b4a3a', 2.6) +
		fill('M0 -116L14 -111L0 -106z', hull) +
		// The one at the helm, leaning out.
		fill('M17 -9C15 -22 18 -30 24 -30C31 -30 32 -20 30 -9z', shirt) +
		dot([25, -35.5], 5.2, '#f3c9a8') +
		fill('M19.500 -36C20 -43 30 -43 30.500 -36z', '#fffaf0') +
		line('M22 -24L10 -17', shirt, 4) +
		fill(body, hull) +
		inside(body, fill('M-44 -5C-20 0 24 0 48 -6V8H-44z', hullDark)) +
		line('M-40 -12.500C-20 -9 24 -9 44 -13.500', '#fffaf0', 2.4) +
		line('M-46 5H-26M-12 7H18M32 5H48', '#fff', 2, 'opacity=".8"')
	);
};
/** The rescue boat: a rubber boat with two people; about 96 wide and 56 high. */
const rescue = () =>
	fill('M34 -14H46V-30H37C35 -30 34 -26 34 -14z', '#2a3a44') +
	fill('M12 -12C10 -30 13 -40 20 -40C27 -40 30 -30 28 -12z', '#fbb13c') +
	line('M14 -28L-2 -22', '#fbb13c', 4.6) +
	dot([20, -46.5], 6, '#a8704f') +
	fill('M13.500 -47C14 -55 26 -55 26.500 -47z', '#f0533f') +
	fill('M-22 -12C-24 -25 -21 -33 -15 -33C-9 -33 -6 -25 -7 -12z', '#f0533f') +
	dot([-15, -39], 5.6, '#fbdcc1') +
	fill('M-21 -39.500C-20.500 -47 -9.500 -47 -9 -39.500z', '#3a2e2a') +
	fill('M-50 -19C-40 -14 20 -14 44 -15C50 -14 50 -2 44 0H-26C-38 0 -48 -8 -50 -19z', '#e5482f') +
	line('M-44 -13C-30 -8 16 -8 45 -9', '#fffaf0', 3) +
	fill('M-26 0H44C48 -1 49 -4 49 -6H-36C-33 -3 -30 -1 -26 0z', '#a92d1b') +
	line('M-58 3H-34M-20 4H22M36 3H58', '#fff', 2.2, 'opacity=".85"');
/** A fish in the air, its nose to the right; about 46 long, its middle on [0, 0]. */
const fish = (back, belly, fin) => {
	const body = 'M24 1C17 -9 2 -12 -14 -3L-25 -12C-23 -5 -23 3 -26 10L-14 3C0 11 16 10 24 1z';
	return (
		fill('M4 -7C0 -16 -6 -17 -11 -16C-8 -12 -7 -8 -7 -5z', fin) +
		fill(body, back) +
		inside(body, fill('M26 2C14 3 0 4 -28 2V16H26z', belly)) +
		fill('M5 3C2 11 -3 12 -7 11C-4 8 -3 5 -2 2z', fin) +
		line('M12.500 -5C10.500 -1 10.500 2 12.500 5.500', fin, 1.1) +
		dot([17.5, -1.6], 1.9, '#fff') +
		dot([18, -1.6], 1.1, '#12242c') +
		line('M6 -5H-2M3 -2.500H-6', '#fff', 1, 'opacity=".5"')
	);
};
/** A small round buoy that marks the course. */
const marker = (color, dark) =>
	`<ellipse cx="0" cy="0" rx="17" ry="4.500" fill="#fff" opacity=".55"/>` +
	(() => {
		const d = 'M-13 -1C-16 -16 -9 -26 0 -26C9 -26 16 -16 13 -1C8 3 -8 3 -13 -1z';
		return (
			fill(d, color) +
			inside(d, fill('M4 -28C12 -18 11 -6 4 4H20V-28z', dark)) +
			fill('M-3 -25H3V-30H-3z', dark) +
			line('M-8 -15C-7 -19 -5 -21 -2 -22', '#fff', 2.2, 'opacity=".8"')
		);
	})();

/** What floats on open water. */
export const BOATS = { sailboat, rescue, fish, marker };
